import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  EntityManager,
  ILike,
  IsNull,
  Not,
  QueryFailedError,
  Repository,
  type FindOptionsWhere,
} from 'typeorm';
import { BancosService } from '../bancos/bancos.service.js';
import { ProductosService } from '../productos/productos.service.js';
import type { Usuario } from '../usuarios/entities/usuario.entity.js';
import type { Producto } from '../productos/entities/producto.entity.js';
import type { CreateNotaEntradaDto, LineaNotaEntradaDto } from './dto/create-nota-entrada.dto.js';
import type { FacturarNotaDto } from './dto/facturar-nota.dto.js';
import type { FiltroNotasDto } from './dto/filtro-notas.dto.js';
import type { LiberarNotaDto } from './dto/liberar-nota.dto.js';
import type { PagarAbastoDto } from './dto/pago-abasto.dto.js';
import type { UpdateNotaEntradaDto } from './dto/update-nota-entrada.dto.js';
import { NotaEntradaLinea } from './entities/nota-entrada-linea.entity.js';
import { calcularSubtotal, calcularTotal } from '../common/dinero.js';
import { exigirMesAbierto } from '../common/cierres.js';
import { hoyGuatemala, validarFecha } from '../common/fechas.js';
import { TipoMovimiento } from '../inventario/entities/movimiento-inventario.entity.js';
import { InventarioService } from '../inventario/inventario.service.js';
import { EstadoNotaEntrada, FormaPago, NotaEntrada } from './entities/nota-entrada.entity.js';

const PG_UNIQUE_VIOLATION = '23505';

export { hoyGuatemala, validarFecha } from '../common/fechas.js';
export { calcularSubtotal, calcularTotal } from '../common/dinero.js';

@Injectable()
export class NotasEntradaService {
  constructor(
    @InjectRepository(NotaEntrada)
    private readonly notasRepo: Repository<NotaEntrada>,
    private readonly productos: ProductosService,
    private readonly bancos: BancosService,
    private readonly inventario: InventarioService,
  ) {}

  /** Registra el pedido con el banco del que se paga. */
  async create(dto: CreateNotaEntradaDto, usuario: Usuario): Promise<NotaEntrada> {
    const { lineas, bancoId, ...datos } = dto;
    validarFecha(dto.fechaPedido, 'del pedido');
    const nuevas = await this.armarLineas(lineas);
    const total = calcularTotal(nuevas.map((l) => l.subtotal));
    const id = await this.notasRepo.manager.transaction(async (manager) => {
      const banco = await this.bancos.paraPedido(manager, bancoId);
      const repo = manager.getRepository(NotaEntrada);
      const nota = repo.create({
        ...datos,
        banco: banco.nombre,
        bancoId,
        lineas: nuevas,
        total,
        registradoPor: usuario,
      });
      return (await this.guardar(nota, repo)).id;
    });
    return this.findOne(id);
  }

  findAll({ estado, formaPago, numeroPedido, facturado }: FiltroNotasDto = {}): Promise<NotaEntrada[]> {
    const where: FindOptionsWhere<NotaEntrada> = {};
    if (estado) where.estado = estado;
    if (formaPago) where.formaPago = formaPago;
    if (facturado) where.facturadoEn = facturado === 'si' ? Not(IsNull()) : IsNull();
    // Solo dígitos: el número de pedido no lleva letras, y así no entran comodines de LIKE.
    const busqueda = numeroPedido?.replace(/\D/g, '');
    if (busqueda) where.numeroPedido = ILike(`%${busqueda}%`);
    return this.notasRepo.find({
      where,
      order: { creadoEn: 'DESC', lineas: { orden: 'ASC' } },
    });
  }

  async findOne(id: string): Promise<NotaEntrada> {
    const nota = await this.notasRepo.findOne({
      where: { id },
      order: { lineas: { orden: 'ASC' } },
    });
    if (!nota) throw new NotFoundException(`Nota de entrada ${id} no encontrada`);
    return nota;
  }

  /**
   * Edita un pedido pendiente; las líneas se reemplazan todas. O cambia todo o nada.
   */
  async update(id: string, dto: UpdateNotaEntradaDto): Promise<NotaEntrada> {
    const actual = await this.findOne(id);
    this.exigirPendiente(actual, 'editar');
    const { lineas, bancoId, ...datos } = dto;
    if (dto.fechaPedido !== undefined) validarFecha(dto.fechaPedido, 'del pedido');
    // Las materias primas que ya estaban en el pedido se aceptan aunque luego se desactivaran.
    const yaEnPedido = new Set(actual.lineas.map((l) => l.producto.id));
    const nuevas = lineas ? await this.armarLineas(lineas, yaEnPedido) : null;

    await this.notasRepo.manager.transaction(async (manager) => {
      const nota = await this.bloquear(manager, id, 'editar');
      const totalAnterior = nota.total;
      const bancoAnterior = nota.bancoId;
      const total = nuevas ? calcularTotal(nuevas.map((l) => l.subtotal)) : totalAnterior;
      const bancoNuevo = bancoId ?? bancoAnterior;
      let nombreBanco = nota.banco;
      if (bancoId && bancoId !== bancoAnterior) {
        nombreBanco = (await this.bancos.paraPedido(manager, bancoId)).nombre;
      }
      if (nuevas) await manager.delete(NotaEntradaLinea, { nota: { id } });
      const repo = manager.getRepository(NotaEntrada);
      repo.merge(nota, datos, { total, bancoId: bancoNuevo, banco: nombreBanco });
      if (nuevas) nota.lineas = nuevas;
      await this.guardar(nota, repo);
    });
    return this.findOne(id);
  }

  /**
   * Marca que el piloto ya recogió el pedido (guarda quién, en qué placa y a dónde va) y suma su materia prima a la existencia
   * (un movimiento de compra por línea), todo en una sola transacción.
   */
  async liberar(id: string, dto: LiberarNotaDto, usuario: Usuario): Promise<NotaEntrada> {
    await this.notasRepo.manager.transaction(async (manager) => {
      // Bloquea la fila: si dos personas liberan a la vez, la segunda espera y ve que ya está liberado.
      const nota = await manager.findOne(NotaEntrada, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
        loadEagerRelations: false,
      });
      if (!nota) throw new NotFoundException(`Nota de entrada ${id} no encontrada`);
      if (nota.estado !== EstadoNotaEntrada.PENDIENTE) {
        throw new ConflictException(`El pedido ${nota.numeroPedido} ya fue liberado`);
      }
      await manager.update(NotaEntrada, { id }, {
        estado: EstadoNotaEntrada.LIBERADO,
        liberadoEn: new Date(),
        liberadoPor: { id: usuario.id },
        piloto: dto.piloto,
        placa: dto.placa,
        destino: dto.destino,
      });
      const lineas = await manager.find(NotaEntradaLinea, {
        where: { nota: { id } },
        order: { orden: 'ASC' },
      });
      const fecha = hoyGuatemala();
      for (const linea of lineas) {
        await this.inventario.mover(manager, {
          productoId: linea.producto.id,
          cantidad: linea.cantidad,
          tipo: TipoMovimiento.COMPRA,
          fecha,
          usuario,
          notaId: id,
        });
      }
    });
    return this.findOne(id);
  }

  /** Marca un pedido liberado como facturado y guarda los datos de la factura. */
  async facturar(id: string, dto: FacturarNotaDto, usuario: Usuario): Promise<NotaEntrada> {
    const nota = await this.findOne(id);
    validarFecha(dto.fechaFactura, 'de la factura');
    if (nota.estado !== EstadoNotaEntrada.LIBERADO) {
      throw new ConflictException(
        `El pedido ${nota.numeroPedido} aún no se ha liberado: libéralo antes de facturarlo`,
      );
    }
    // Condicional: si dos personas facturan a la vez, solo una gana.
    const resultado = await this.notasRepo.update(
      { id, estado: EstadoNotaEntrada.LIBERADO, facturadoEn: IsNull() },
      {
        facturaNumero: dto.numeroFactura.trim(),
        facturaSap: dto.numeroSap?.trim() || null,
        facturaFecha: dto.fechaFactura,
        facturaObservaciones: dto.observaciones?.trim() || null,
        ...(dto.diasGracia === undefined ? {} : { diasGracia: dto.diasGracia }),
        facturadoEn: new Date(),
        facturadoPor: { id: usuario.id },
      },
    );
    if (!resultado.affected) {
      throw new ConflictException(`El pedido ${nota.numeroPedido} ya está facturado`);
    }
    return this.findOne(id);
  }

  /** Quita la factura de un pedido (si se marcó por error); vuelve a "Por facturar". */
  async deshacerFactura(id: string): Promise<NotaEntrada> {
    const nota = await this.findOne(id);
    if (nota.pagadoEn) throw new ConflictException(`La factura del pedido ${nota.numeroPedido} ya está pagada: quita primero el pago`);
    const resultado = await this.notasRepo.update(
      { id, facturadoEn: Not(IsNull()), pagadoEn: IsNull() },
      {
        facturaNumero: null,
        facturaSap: null,
        facturaFecha: null,
        facturaObservaciones: null,
        facturadoEn: null,
        facturadoPor: null,
      },
    );
    if (!resultado.affected) {
      throw new ConflictException(`El pedido ${nota.numeroPedido} no está facturado`);
    }
    return this.findOne(id);
  }

  /** Registra el pago de la factura de un pedido por abasto. Desde aquí baja el saldo del banco. */
  async pagar(id: string, dto: PagarAbastoDto, usuario: Usuario): Promise<NotaEntrada> {
    validarFecha(dto.fecha, 'del pago');
    await this.notasRepo.manager.transaction(async (manager) => {
      const nota = await this.bloquearAbasto(manager, id);
      if (!nota.facturadoEn) throw new ConflictException(`El pedido ${nota.numeroPedido} aún no tiene factura: anótala antes de pagarla`);
      if (nota.pagadoEn) throw new ConflictException(`El pedido ${nota.numeroPedido} ya está pagado`);
      if (nota.facturaFecha && dto.fecha < nota.facturaFecha) {
        throw new BadRequestException('La fecha del pago no puede ser anterior a la de la factura');
      }
      await exigirMesAbierto(manager, dto.fecha, 'registrar pagos de abasto en él');
      await this.bancos.paraPedido(manager, dto.bancoId);
      await manager.update(NotaEntrada, { id }, {
        pagoFecha: dto.fecha,
        pagoBancoId: dto.bancoId,
        pagoInteres: dto.interes || null,
        pagoReferencia: dto.referencia?.trim() || null,
        pagadoEn: new Date(),
        pagadoPor: { id: usuario.id },
      });
    });
    return this.findOne(id);
  }

  /** Quita el pago: el abasto vuelve a quedar pendiente y el dinero regresa al saldo del banco. */
  async anularPago(id: string, motivo: string): Promise<NotaEntrada> {
    if (!motivo.trim()) throw new BadRequestException('Escribe el motivo');
    await this.notasRepo.manager.transaction(async (manager) => {
      const nota = await this.bloquearAbasto(manager, id);
      if (!nota.pagadoEn) throw new ConflictException(`El pedido ${nota.numeroPedido} no está pagado`);
      if (nota.pagoFecha) await exigirMesAbierto(manager, nota.pagoFecha, 'quitar sus pagos de abasto');
      await manager.update(NotaEntrada, { id }, {
        pagoFecha: null,
        pagoBancoId: null,
        pagoInteres: null,
        pagoReferencia: null,
        pagadoEn: null,
        pagadoPor: null,
      });
    });
    return this.findOne(id);
  }

  async cambiarDiasGracia(id: string, diasGracia: number): Promise<NotaEntrada> {
    await this.notasRepo.manager.transaction(async (manager) => {
      const nota = await this.bloquearAbasto(manager, id);
      if (nota.pagadoEn) throw new ConflictException(`El pedido ${nota.numeroPedido} ya está pagado`);
      await manager.update(NotaEntrada, { id }, { diasGracia });
    });
    return this.findOne(id);
  }

  private async bloquearAbasto(manager: EntityManager, id: string): Promise<NotaEntrada> {
    const nota = await manager.findOne(NotaEntrada, { where: { id }, lock: { mode: 'pessimistic_write' }, loadEagerRelations: false });
    if (!nota) throw new NotFoundException(`Nota de entrada ${id} no encontrada`);
    if (nota.formaPago !== FormaPago.ABASTO) throw new ConflictException(`El pedido ${nota.numeroPedido} no es por abasto`);
    return nota;
  }

  /** Elimina un pedido pendiente. */
  async remove(id: string): Promise<void> {
    await this.notasRepo.manager.transaction(async (manager) => {
      await this.bloquear(manager, id, 'eliminar');
      await manager.delete(NotaEntrada, { id });
    });
  }

  /** Lee la nota bloqueando su fila hasta el fin de la transacción, y exige que esté pendiente. */
  private async bloquear(manager: EntityManager, id: string, accion: string): Promise<NotaEntrada> {
    const nota = await manager.findOne(NotaEntrada, {
      where: { id },
      lock: { mode: 'pessimistic_write' },
      loadEagerRelations: false,
    });
    if (!nota) throw new NotFoundException(`Nota de entrada ${id} no encontrada`);
    this.exigirPendiente(nota, accion);
    return nota;
  }

  /** Valida las líneas (materia prima existente, activa y sin repetir) y calcula subtotales. */
  private async armarLineas(
    lineas: LineaNotaEntradaDto[],
    permitidasInactivas: Set<string> = new Set(),
  ): Promise<NotaEntradaLinea[]> {
    const vistos = new Set<string>();
    const productos: Producto[] = [];
    for (const linea of lineas) {
      const producto = await this.productos.findOne(linea.productoId);
      if (vistos.has(producto.id)) {
        throw new BadRequestException(
          `${producto.nombre} está repetida en el pedido: súmala en una sola línea`,
        );
      }
      if (!producto.activo && !permitidasInactivas.has(producto.id)) {
        throw new BadRequestException(`${producto.nombre} está desactivada`);
      }
      vistos.add(producto.id);
      productos.push(producto);
    }
    return lineas.map((linea, i) =>
      Object.assign(new NotaEntradaLinea(), {
        orden: i + 1,
        producto: productos[i],
        cantidad: linea.cantidad,
        precioUnitario: linea.precioUnitario,
        subtotal: calcularSubtotal(linea.cantidad, linea.precioUnitario),
      }),
    );
  }

  private exigirPendiente(nota: NotaEntrada, accion: string) {
    if (nota.estado !== EstadoNotaEntrada.PENDIENTE) {
      throw new ConflictException(
        `No se puede ${accion} el pedido ${nota.numeroPedido}: ya fue liberado`,
      );
    }
  }

  private async guardar(
    nota: NotaEntrada,
    repo: Repository<NotaEntrada> = this.notasRepo,
  ): Promise<NotaEntrada> {
    try {
      return await repo.save(nota);
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === PG_UNIQUE_VIOLATION
      ) {
        throw new ConflictException(
          `Ya existe una nota de entrada con el pedido ${nota.numeroPedido}`,
        );
      }
      throw error;
    }
  }
}
