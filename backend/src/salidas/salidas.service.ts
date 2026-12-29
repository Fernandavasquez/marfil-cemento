import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, LessThanOrEqual, MoreThanOrEqual, Repository, type EntityManager, type FindOptionsWhere } from 'typeorm';
import { CobrosService } from '../cobros/cobros.service.js';
import type { FormaCobro } from '../cobros/entities/cobro.entity.js';
import { ClientesService } from '../clientes/clientes.service.js';
import { calcularSubtotal, calcularTotal, quetzales } from '../common/dinero.js';
import { validarFecha } from '../common/fechas.js';
import { exigirMesAbierto } from '../common/cierres.js';
import { facturasDeSalidas, lineasFacturadas, textoSalida } from '../common/salidas-facturadas.js';
import { TipoMovimiento } from '../inventario/entities/movimiento-inventario.entity.js';
import { InventarioService } from '../inventario/inventario.service.js';
import type { Producto } from '../productos/entities/producto.entity.js';
import { ProductosService } from '../productos/productos.service.js';
import type { Usuario } from '../usuarios/entities/usuario.entity.js';
import type { CreateSalidaDto } from './dto/create-salida.dto.js';
import type { FiltroSalidasDto } from './dto/filtro-salidas.dto.js';
import { SalidaLinea } from './entities/salida-linea.entity.js';
import { EstadoSalida, FormaPagoSalida, Salida } from './entities/salida.entity.js';

@Injectable()
export class SalidasService {
  constructor(
    @InjectRepository(Salida)
    private readonly salidasRepo: Repository<Salida>,
    private readonly clientes: ClientesService,
    private readonly productos: ProductosService,
    private readonly inventario: InventarioService,
    private readonly cobros: CobrosService,
  ) {}

  /** Registra la salida, resta cada materia prima de la existencia y guarda lo que se pagó, todo en una transacción. */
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

    const conFactura = dto.conFactura ?? true;
    const lineas = dto.lineas.map((l, i) => {
      const precioUnitario = l.precioUnitario ?? productos[i]!.precioVenta;
      return Object.assign(new SalidaLinea(), {
        orden: i + 1,
        producto: productos[i],
        cantidad: l.cantidad,
        precioUnitario,
        subtotal: calcularSubtotal(l.cantidad, precioUnitario),
      });
    });
    const total = calcularTotal(lineas.map((l) => l.subtotal));
    const { pago, formaPago } = dto;
    if (pago && (!formaPago || formaPago === FormaPagoSalida.CREDITO)) {
      throw new BadRequestException(formaPago ? 'Una salida a crédito no lleva pago: elige cómo pagó' : 'Indica cómo pagó el cliente');
    }
    if (!conFactura && total <= 0) {
      throw new BadRequestException('Una salida sin factura necesita precio, para saber cuánto cobrar');
    }

    const id = await this.salidasRepo.manager.transaction(async (manager) => {
      await exigirMesAbierto(manager, dto.fecha, 'registrar salidas en él');
      const salida = await manager.save(
        manager.create(Salida, {
          fecha: dto.fecha,
          cliente,
          observaciones: dto.observaciones?.trim() || null,
          conFactura,
          formaPago: dto.formaPago ?? null,
          registradoPor: { id: usuario.id },
          lineas,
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
      if (pago) {
        await this.cobros.registrar(
          manager,
          { tipo: 'salida', id: salida.id, texto: textoSalida(salida.numero), fecha: dto.fecha, total },
          // Sin el crédito, las formas de pago de la salida son las mismas de los cobros.
          { fecha: dto.fecha, forma: formaPago as unknown as FormaCobro, ...pago },
          usuario,
        );
      }
      return salida.id;
    });
    return this.findOne(id);
  }

  /** Salidas más recientes primero, cada una con sus facturas vigentes y lo ya facturado de cada línea. */
  async findAll(filtro: FiltroSalidasDto = {}): Promise<Salida[]> {
    const where: FindOptionsWhere<Salida> = {};
    if (filtro.clienteId) where.cliente = { id: filtro.clienteId };
    if (filtro.estado) where.estado = filtro.estado;
    if (filtro.desde && filtro.hasta) where.fecha = Between(filtro.desde, filtro.hasta);
    else if (filtro.desde) where.fecha = MoreThanOrEqual(filtro.desde);
    else if (filtro.hasta) where.fecha = LessThanOrEqual(filtro.hasta);
    const salidas = await this.completar(
      await this.salidasRepo.find({
        where,
        order: { fecha: 'DESC', numero: 'DESC', lineas: { orden: 'ASC' } },
      }),
    );
    const falta = (s: Salida) => s.lineas.some((l) => (l.facturado ?? 0) < l.cantidad);
    if (filtro.facturada === 'si') return salidas.filter((s) => s.facturas?.length && !falta(s));
    if (filtro.facturada === 'no') return salidas.filter((s) => s.conFactura && falta(s) && s.estado === EstadoSalida.VIGENTE);
    if (filtro.facturada === 'no-quiere') return salidas.filter((s) => !s.conFactura && s.estado === EstadoSalida.VIGENTE);
    return salidas;
  }

  /**
   * Agrega a cada salida las facturas vigentes que la cobran, lo facturado por línea y su total. Las que se registraron
   * antes de guardar precios se calculan con el precio de venta actual y lo indican.
   */
  private async completar(salidas: Salida[]): Promise<Salida[]> {
    const ids = salidas.map((s) => s.id);
    const [facturas, lineas, pagos] = await Promise.all([
      facturasDeSalidas(this.salidasRepo.manager, ids),
      lineasFacturadas(this.salidasRepo.manager, ids),
      this.salidasRepo.manager.query(
        `SELECT COALESCE(salida_id, salida_origen_id) AS salida, SUM(monto) AS pagado,
                COALESCE(SUM(monto) FILTER (WHERE salida_id IS NOT NULL), 0) AS anticipo
         FROM cobros WHERE estado = 'vigente' AND (salida_id = ANY($1::uuid[]) OR salida_origen_id = ANY($1::uuid[])) GROUP BY 1`,
        [ids],
      ) as Promise<{ salida: string; pagado: string; anticipo: string }[]>,
    ]);
    const pagoDe = new Map(pagos.map((p) => [p.salida, p]));
    const facturado = new Map(lineas.map((l) => [l.lineaId, l.facturado]));
    for (const s of salidas) {
      s.facturas = facturas.get(s.id) ?? [];
      s.pagado = Number(pagoDe.get(s.id)?.pagado ?? 0);
      s.anticipo = s.conFactura ? Number(pagoDe.get(s.id)?.anticipo ?? 0) : 0;
      s.precioEstimado = s.lineas.some((l) => l.precioUnitario === null);
      for (const l of s.lineas) {
        l.facturado = facturado.get(l.id) ?? 0;
        l.precioUnitario ??= l.producto.precioVenta;
        l.subtotal ??= calcularSubtotal(l.cantidad, l.precioUnitario);
      }
      s.total = calcularTotal(s.lineas.map((l) => l.subtotal ?? 0));
    }
    return salidas;
  }

  async findOne(id: string): Promise<Salida> {
    const salida = await this.salidasRepo.findOne({ where: { id }, order: { lineas: { orden: 'ASC' } } });
    if (!salida) throw new NotFoundException(`Salida ${id} no encontrada`);
    const [completa] = await this.completar([salida]);
    return completa!;
  }

  /** Bloquea la salida (para no cruzarse con una factura, un cobro u otro cambio) y revisa que se pueda tocar. */
  private async bloquear(manager: EntityManager, id: string, anulada: string, cerrado: string): Promise<Salida> {
    const salida = await manager.findOne(Salida, {
      where: { id },
      lock: { mode: 'pessimistic_write' },
      loadEagerRelations: false,
    });
    if (!salida) throw new NotFoundException(`Salida ${id} no encontrada`);
    if (salida.estado === EstadoSalida.ANULADA) {
      throw new ConflictException(`La salida ${textoSalida(salida.numero)} ${anulada}`);
    }
    await exigirMesAbierto(manager, salida.fecha, cerrado);
    const factura = (await facturasDeSalidas(manager, [id])).get(id)?.[0];
    if (factura) {
      const numero = factura.serie ? `${factura.serie}-${factura.numero}` : factura.numero;
      throw new ConflictException(`La salida ${textoSalida(salida.numero)} ya está en la factura ${numero}: anula primero la factura`);
    }
    const [cobrado] = (await manager.query(
      `SELECT SUM(monto) AS pagado FROM cobros WHERE salida_id = $1 AND estado = 'vigente'`,
      [id],
    )) as { pagado: string | null }[];
    const pagado = Number(cobrado?.pagado ?? 0);
    if (pagado > 0) {
      throw new ConflictException(
        `La salida ${textoSalida(salida.numero)} tiene cobros por ${quetzales(pagado)}: anúlalos primero en Cobros a clientes`,
      );
    }
    return salida;
  }

  /**
   * Cambia si el cliente quiere factura. Sin factura, la salida ya no queda pendiente de facturar:
   * cuenta como venta y se cobra directamente, así que sus precios quedan fijos desde ese momento.
   */
  async cambiarFactura(id: string, conFactura: boolean): Promise<Salida> {
    await this.salidasRepo.manager.transaction(async (manager) => {
      const salida = await this.bloquear(manager, id, 'está anulada', 'cambiar sus salidas');
      if (salida.conFactura === conFactura) return;
      if (!conFactura) {
        const lineas = await manager.find(SalidaLinea, { where: { salida: { id } } });
        for (const l of lineas) {
          if (l.precioUnitario !== null && l.subtotal !== null) continue;
          l.precioUnitario ??= l.producto.precioVenta;
          l.subtotal = calcularSubtotal(l.cantidad, l.precioUnitario);
          await manager.update(SalidaLinea, { id: l.id }, { precioUnitario: l.precioUnitario, subtotal: l.subtotal });
        }
        if (calcularTotal(lineas.map((l) => l.subtotal ?? 0)) <= 0) {
          throw new BadRequestException(`La salida ${textoSalida(salida.numero)} no tiene precio: no se sabría cuánto cobrar`);
        }
      }
      await manager.update(Salida, { id }, { conFactura });
    });
    return this.findOne(id);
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
      // Con la fila bloqueada, dos anulaciones a la vez no devuelven la existencia dos veces.
      const salida = await this.bloquear(manager, id, 'ya estaba anulada', 'anular sus salidas');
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
