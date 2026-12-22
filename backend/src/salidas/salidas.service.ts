import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, LessThanOrEqual, MoreThanOrEqual, Repository, type FindOptionsWhere } from 'typeorm';
import { ClientesService } from '../clientes/clientes.service.js';
import { validarFecha } from '../common/fechas.js';
import { exigirMesAbierto } from '../common/cierres.js';
import { facturasDeSalidas, textoSalida } from '../common/salidas-facturadas.js';
import { TipoMovimiento } from '../inventario/entities/movimiento-inventario.entity.js';
import { InventarioService } from '../inventario/inventario.service.js';
import type { Producto } from '../productos/entities/producto.entity.js';
import { ProductosService } from '../productos/productos.service.js';
import type { Usuario } from '../usuarios/entities/usuario.entity.js';
import type { CreateSalidaDto } from './dto/create-salida.dto.js';
import type { FiltroSalidasDto } from './dto/filtro-salidas.dto.js';
import { SalidaLinea } from './entities/salida-linea.entity.js';
import { EstadoSalida, Salida } from './entities/salida.entity.js';

@Injectable()
export class SalidasService {
  constructor(
    @InjectRepository(Salida)
    private readonly salidasRepo: Repository<Salida>,
    private readonly clientes: ClientesService,
    private readonly productos: ProductosService,
    private readonly inventario: InventarioService,
  ) {}

  /** Registra la salida y resta cada materia prima de la existencia, todo en una transacción. */
  async create(dto: CreateSalidaDto, usuario: Usuario): Promise<Salida> {
    validarFecha(dto.fecha, 'de la salida');
    const cliente = await this.clientes.findOne(dto.clienteId);
    if (!cliente.activo) throw new BadRequestException(`El cliente ${cliente.nombre} está desactivado`);

    const vistos = new Set<string>();
    const productos: Producto[] = [];
    for (const linea of dto.lineas) {
      const producto = await this.productos.findOne(linea.productoId);
      if (vistos.has(producto.id)) {
        throw new BadRequestException(`${producto.nombre} está repetida: súmala en una sola línea`);
      }
      if (!producto.activo) throw new BadRequestException(`${producto.nombre} está desactivada`);
      vistos.add(producto.id);
      productos.push(producto);
    }

    const id = await this.salidasRepo.manager.transaction(async (manager) => {
      await exigirMesAbierto(manager, dto.fecha, 'registrar salidas en él');
      const salida = await manager.save(
        manager.create(Salida, {
          fecha: dto.fecha,
          cliente,
          observaciones: dto.observaciones?.trim() || null,
          registradoPor: { id: usuario.id },
          lineas: dto.lineas.map((l, i) =>
            Object.assign(new SalidaLinea(), { orden: i + 1, producto: productos[i], cantidad: l.cantidad }),
          ),
        }),
      );
      // Siempre en el mismo orden (por id) para que dos salidas a la vez no se bloqueen entre sí.
      const ordenadas = [...dto.lineas].sort((a, b) => a.productoId.localeCompare(b.productoId));
      for (const linea of ordenadas) {
        await this.inventario.mover(manager, {
          productoId: linea.productoId,
          cantidad: -linea.cantidad,
          tipo: TipoMovimiento.SALIDA,
          fecha: dto.fecha,
          usuario,
          salidaId: salida.id,
        });
      }
      return salida.id;
    });
    return this.findOne(id);
  }

  /** Salidas más recientes primero, cada una con su factura vigente (o null). */
  async findAll(filtro: FiltroSalidasDto = {}): Promise<Salida[]> {
    const where: FindOptionsWhere<Salida> = {};
    if (filtro.clienteId) where.cliente = { id: filtro.clienteId };
    if (filtro.estado) where.estado = filtro.estado;
    if (filtro.desde && filtro.hasta) where.fecha = Between(filtro.desde, filtro.hasta);
    else if (filtro.desde) where.fecha = MoreThanOrEqual(filtro.desde);
    else if (filtro.hasta) where.fecha = LessThanOrEqual(filtro.hasta);
    const salidas = await this.conFactura(
      await this.salidasRepo.find({
        where,
        order: { fecha: 'DESC', numero: 'DESC', lineas: { orden: 'ASC' } },
      }),
    );
    if (filtro.facturada === 'si') return salidas.filter((s) => s.factura);
    if (filtro.facturada === 'no') return salidas.filter((s) => !s.factura && s.estado === EstadoSalida.VIGENTE);
    return salidas;
  }

  /** Agrega a cada salida la factura vigente que la cobra. */
  private async conFactura(salidas: Salida[]): Promise<Salida[]> {
    const facturas = await facturasDeSalidas(this.salidasRepo.manager, salidas.map((s) => s.id));
    for (const s of salidas) s.factura = facturas.get(s.id) ?? null;
    return salidas;
  }

  async findOne(id: string): Promise<Salida> {
    const salida = await this.salidasRepo.findOne({ where: { id }, order: { lineas: { orden: 'ASC' } } });
    if (!salida) throw new NotFoundException(`Salida ${id} no encontrada`);
    const [conFactura] = await this.conFactura([salida]);
    return conFactura!;
  }

  /**
   * Anula una salida registrada por error: se conserva con su motivo y su materia prima
   * regresa a la existencia. En el kárdex queda la salida y, aparte, su devolución, con la
   * misma fecha de la salida para que las ventas de ese mes queden como si no hubiera salido.
   */
  async anular(id: string, motivo: string, usuario: Usuario): Promise<Salida> {
    const texto = motivo.trim();
    if (!texto) throw new BadRequestException('Escribe el motivo de la anulación');
    await this.salidasRepo.manager.transaction(async (manager) => {
      // Bloquea la fila: dos anulaciones a la vez no devuelven la existencia dos veces,
      // ni se cruza con una factura que la esté tomando.
      const salida = await manager.findOne(Salida, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
        loadEagerRelations: false,
      });
      if (!salida) throw new NotFoundException(`Salida ${id} no encontrada`);
      if (salida.estado === EstadoSalida.ANULADA) {
        throw new ConflictException(`La salida ${textoSalida(salida.numero)} ya estaba anulada`);
      }
      await exigirMesAbierto(manager, salida.fecha, 'anular sus salidas');
      const factura = (await facturasDeSalidas(manager, [id])).get(id);
      if (factura) {
        const numero = factura.serie ? `${factura.serie}-${factura.numero}` : factura.numero;
        throw new ConflictException(`La salida ${textoSalida(salida.numero)} ya está en la factura ${numero}: anula primero la factura`);
      }
      await manager.update(
        Salida,
        { id },
        { estado: EstadoSalida.ANULADA, motivoAnulacion: texto, anuladaEn: new Date(), anuladaPor: { id: usuario.id } },
      );
      const lineas = await manager.find(SalidaLinea, { where: { salida: { id } } });
      for (const linea of [...lineas].sort((a, b) => a.producto.id.localeCompare(b.producto.id))) {
        await this.inventario.mover(manager, {
          productoId: linea.producto.id,
          cantidad: linea.cantidad,
          tipo: TipoMovimiento.SALIDA,
          fecha: salida.fecha,
          usuario,
          salidaId: id,
          motivo: texto,
        });
      }
    });
    return this.findOne(id);
  }
}
