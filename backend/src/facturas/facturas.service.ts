import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Between,
  LessThanOrEqual,
  MoreThanOrEqual,
  QueryFailedError,
  Repository,
  type EntityManager,
  type FindOptionsWhere,
} from 'typeorm';
import { ClientesService } from '../clientes/clientes.service.js';
import { nitValido, normalizarNit } from '../clientes/nit.js';
import { saldoFactura } from '../cobros/calculo.js';
import { calcularSubtotal, calcularTotal, quetzales } from '../common/dinero.js';
import { exigirMesAbierto } from '../common/cierres.js';
import { hoyGuatemala, validarFecha } from '../common/fechas.js';
import { lineasFacturadas, textoSalida } from '../common/salidas-facturadas.js';
import type { Producto } from '../productos/entities/producto.entity.js';
import { ProductosService } from '../productos/productos.service.js';
import type { Usuario } from '../usuarios/entities/usuario.entity.js';
import type { CreateFacturaDto } from './dto/create-factura.dto.js';
import type { FiltroFacturasDto } from './dto/filtro-facturas.dto.js';
import type { FiltroResumenDto } from './dto/filtro-resumen.dto.js';
import { completarMeses, ultimosMeses, type Estadisticas, type TopVenta } from './estadisticas.js';
import { aplicarAnticipos } from './anticipos.js';
import { repartir, type Reparto } from './reparto.js';
import { armarResumen, type FilaResumenBruta, type ResumenFacturacion } from './resumen.js';
import { FacturaLinea } from './entities/factura-linea.entity.js';
import { EstadoFactura, Factura } from './entities/factura.entity.js';

const PG_UNIQUE_VIOLATION = '23505';

/** Mayúsculas y sin espacios: "a 1" y "A1" son la misma serie. */
const limpiarCodigo = (texto: string | undefined) => (texto ?? '').toUpperCase().replace(/\s+/g, '');

/** "A1-123" o solo "123" si no hay serie. */
export const textoFactura = (f: Pick<Factura, 'serie' | 'numero'>) => (f.serie ? `${f.serie}-${f.numero}` : f.numero);

@Injectable()
export class FacturasService {
  constructor(
    @InjectRepository(Factura)
    private readonly facturasRepo: Repository<Factura>,
    private readonly clientes: ClientesService,
    private readonly productos: ProductosService,
  ) {}

  async create(dto: CreateFacturaDto, usuario: Usuario): Promise<Factura> {
    validarFecha(dto.fecha, 'de la factura');
    const serie = limpiarCodigo(dto.serie);
    const numero = limpiarCodigo(dto.numero);
    if (!numero) throw new BadRequestException('Ingresa el número de factura');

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

    const lineas = dto.lineas.map((l, i) =>
      Object.assign(new FacturaLinea(), {
        orden: i + 1,
        producto: productos[i],
        cantidad: l.cantidad,
        precioUnitario: l.precioUnitario,
        subtotal: calcularSubtotal(l.cantidad, l.precioUnitario),
      }),
    );

    const salidaIds = dto.salidaIds ?? [];
    if (new Set(salidaIds).size !== salidaIds.length) throw new BadRequestException('Hay una salida repetida');

    const otroNombre = this.revisarOtroNombre(dto, salidaIds);

    await exigirMesAbierto(this.facturasRepo.manager, dto.fecha, 'registrar facturas en él');
    const existente = await this.facturasRepo.findOne({ where: { serie, numero }, loadEagerRelations: false });
    if (existente) throw new ConflictException(`La factura ${textoFactura({ serie, numero })} ya está registrada`);

    try {
      const id = await this.facturasRepo.manager.transaction(async (manager) => {
        const reparto = await this.revisarSalidas(manager, salidaIds, cliente.id, lineas);
        const repo = manager.getRepository(Factura);
        const factura = await repo.save(
          repo.create({
          serie,
          numero,
          fecha: dto.fecha,
          cliente,
          ...otroNombre,
          lineas,
          total: calcularTotal(lineas.map((l) => l.subtotal)),
          observaciones: dto.observaciones?.trim() || null,
          registradoPor: { id: usuario.id },
        }),
        );
        if (salidaIds.length) {
          await manager.query(
            `INSERT INTO facturas_salidas (factura_id, salida_id) SELECT $1, UNNEST($2::uuid[])`,
            [factura.id, salidaIds],
          );
          await manager.query(
            `INSERT INTO facturas_salidas_lineas (factura_id, salida_linea_id, cantidad)
             SELECT $1, * FROM UNNEST($2::uuid[], $3::int[])`,
            [factura.id, reparto.map((r) => r.lineaId), reparto.map((r) => r.cantidad)],
          );
          await this.pasarAnticipos(manager, factura.id, calcularTotal(lineas.map((l) => l.subtotal)), salidaIds);
        }
        return factura.id;
      });
      return this.findOne(id);
    } catch (error) {
      // Dos personas registrando el mismo número a la vez.
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === PG_UNIQUE_VIOLATION
      ) {
        throw new ConflictException(`La factura ${textoFactura({ serie, numero })} ya está registrada`);
      }
      throw error;
    }
  }

  /**
   * Lo que se pagó al salir el material pasa a la factura, hasta su total. Si el pago alcanza para más,
   * se parte: el resto sigue en la salida para la siguiente factura.
   */
  private async pasarAnticipos(manager: EntityManager, facturaId: string, total: number, salidaIds: string[]) {
    const anticipos = (await manager.query(
      `SELECT id, monto FROM cobros WHERE salida_id = ANY($1::uuid[]) AND estado = 'vigente' ORDER BY fecha, creado_en FOR UPDATE`,
      [salidaIds],
    )) as { id: string; monto: string }[];
    for (const a of aplicarAnticipos(total, anticipos.map((x) => ({ id: x.id, monto: Number(x.monto) })))) {
      if (a.resto > 0) {
        await manager.query(
          `INSERT INTO cobros (salida_id, fecha, monto, forma, banco_id, referencia, observaciones, registrado_por_id, creado_en)
           SELECT salida_id, fecha, $2, forma, banco_id, referencia, observaciones, registrado_por_id, creado_en FROM cobros WHERE id = $1`,
          [a.id, a.resto],
        );
      }
      await manager.query(
        `UPDATE cobros SET factura_id = $2, salida_origen_id = salida_id, salida_id = NULL, monto = $3 WHERE id = $1`,
        [a.id, facturaId, a.monto],
      );
    }
  }

  /**
   * El cliente sigue siendo quien compró: el otro nombre solo cambia a quién sale la factura.
   * Por eso va siempre ligada a sus salidas, para que se vea de qué compra es.
   */
  private revisarOtroNombre(dto: CreateFacturaDto, salidaIds: string[]) {
    const aNombreDe = dto.aNombreDe?.trim() || null;
    const nit = dto.aNombreNit?.trim() || null;
    if (!aNombreDe && !nit) return { aNombreDe: null, aNombreNit: null };
    if (!aNombreDe) throw new BadRequestException('Ingresa el nombre que llevará la factura');
    if (!nit) throw new BadRequestException('Ingresa el NIT que llevará la factura, o C/F');
    const aNombreNit = normalizarNit(nit);
    if (!nitValido(aNombreNit)) {
      throw new BadRequestException(`El NIT ${nit} no es válido: solo números, con una K opcional al final (o C/F).`);
    }
    if (!salidaIds.length) {
      throw new BadRequestException('Para facturar a otro nombre, marca la salida de quien compró');
    }
    return { aNombreDe, aNombreNit };
  }

  /**
   * Las salidas a ligar deben existir, ser del cliente de la factura, no estar anuladas ni marcadas
   * "sin factura", y tener por facturar lo que cobra la factura. Se bloquean para que dos facturas a la vez no
   * pasen de lo que falta. Devuelve cuánto se cobra de cada línea, empezando por la salida más antigua.
   */
  private async revisarSalidas(manager: EntityManager, salidaIds: string[], clienteId: string, lineas: FacturaLinea[]): Promise<Reparto[]> {
    if (!salidaIds.length) return [];
    const filas = (await manager.query(
      `SELECT id, numero, to_char(fecha, 'YYYY-MM-DD') AS fecha, cliente_id, estado, con_factura FROM salidas WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE`,
      [salidaIds],
    )) as { id: string; numero: number; fecha: string; cliente_id: string; estado: string; con_factura: boolean }[];
    if (filas.length !== salidaIds.length) throw new NotFoundException('Una de las salidas ya no existe: vuelve a cargar la lista');
    const ajena = filas.find((s) => s.cliente_id !== clienteId);
    if (ajena) throw new BadRequestException(`La salida ${textoSalida(ajena.numero)} es de otro cliente`);
    const anulada = filas.find((s) => s.estado === 'anulada');
    if (anulada) throw new ConflictException(`La salida ${textoSalida(anulada.numero)} está anulada`);
    const sinFactura = filas.find((s) => !s.con_factura);
    if (sinFactura) {
      throw new ConflictException(`La salida ${textoSalida(sinFactura.numero)} es sin factura: cámbiala primero a "con factura" en Salidas de bodega`);
    }
    const deSalidas = await lineasFacturadas(manager, salidaIds);
    const r = repartir(
      lineas.map((l) => ({ productoId: l.producto.id, nombre: l.producto.nombre, cantidad: l.cantidad })),
      [...filas]
        .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.numero - b.numero)
        .map((s) => ({ id: s.id, numero: s.numero, lineas: deSalidas.filter((l) => l.salidaId === s.id) })),
    );
    if ('error' in r) throw new ConflictException(r.error);
    return r.reparto;
  }

  /**
   * Ventas de los últimos 12 meses (con el actual) y lo que más se vendió en ese tiempo.
   * Son ventas las facturas y las salidas que el cliente pidió sin factura.
   */
  async estadisticas(): Promise<Estadisticas> {
    const meses = ultimosMeses(hoyGuatemala().slice(0, 7), 12);
    const desde = `${meses[0]}-01`;
    const hasta = hoyGuatemala();
    const q = (sql: string) => this.facturasRepo.manager.query(sql, [desde, hasta]);
    const [porMes, materia, clientes] = await Promise.all([
      q(`SELECT mes, SUM(facturado) AS facturado, SUM(sin_factura) AS "sinFactura", SUM(cobrado) AS cobrado, SUM(facturas)::int AS facturas FROM (
           SELECT to_char(fecha, 'YYYY-MM') AS mes, total AS facturado, 0 AS sin_factura, 0 AS cobrado, 1 AS facturas FROM facturas
           WHERE estado = 'vigente' AND fecha BETWEEN $1 AND $2
           UNION ALL
           SELECT to_char(s.fecha, 'YYYY-MM'), 0, l.subtotal, 0, 0 FROM salidas s JOIN salidas_lineas l ON l.salida_id = s.id
           WHERE s.estado = 'vigente' AND NOT s.con_factura AND s.fecha BETWEEN $1 AND $2
           UNION ALL
           SELECT to_char(fecha, 'YYYY-MM'), 0, 0, monto, 0 FROM cobros WHERE estado = 'vigente' AND fecha BETWEEN $1 AND $2
         ) t GROUP BY mes`),
      q(`SELECT p.id, p.nombre, SUM(l.subtotal) AS monto, SUM(l.cantidad) AS cantidad
         FROM (
           SELECT l.producto_id, l.subtotal, l.cantidad FROM facturas f JOIN facturas_lineas l ON l.factura_id = f.id
           WHERE f.estado = 'vigente' AND f.fecha BETWEEN $1 AND $2
           UNION ALL
           SELECT l.producto_id, l.subtotal, l.cantidad FROM salidas s JOIN salidas_lineas l ON l.salida_id = s.id
           WHERE s.estado = 'vigente' AND NOT s.con_factura AND s.fecha BETWEEN $1 AND $2
         ) l JOIN productos p ON p.id = l.producto_id
         GROUP BY p.id, p.nombre ORDER BY monto DESC LIMIT 8`),
      q(`SELECT c.id, c.nombre, SUM(v.total) AS monto, COUNT(*)::int AS cantidad
         FROM (
           SELECT cliente_id, total FROM facturas WHERE estado = 'vigente' AND fecha BETWEEN $1 AND $2
           UNION ALL
           SELECT s.cliente_id, (SELECT SUM(l.subtotal) FROM salidas_lineas l WHERE l.salida_id = s.id) FROM salidas s
           WHERE s.estado = 'vigente' AND NOT s.con_factura AND s.fecha BETWEEN $1 AND $2
         ) v JOIN clientes c ON c.id = v.cliente_id
         GROUP BY c.id, c.nombre ORDER BY monto DESC LIMIT 8`),
    ]);
    const top = (filas: Record<string, unknown>[]): TopVenta[] =>
      filas.map((f) => ({ id: String(f.id), nombre: String(f.nombre), monto: Number(f.monto), cantidad: Number(f.cantidad) }));
    return { desde, hasta, meses: completarMeses(meses, porMes), materiaPrima: top(materia), clientes: top(clientes) };
  }

  /** Facturas más recientes primero. */
  findAll(filtro: FiltroFacturasDto = {}): Promise<Factura[]> {
    const where: FindOptionsWhere<Factura> = {};
    if (filtro.clienteId) where.cliente = { id: filtro.clienteId };
    if (filtro.estado) where.estado = filtro.estado;
    if (filtro.desde && filtro.hasta) where.fecha = Between(filtro.desde, filtro.hasta);
    else if (filtro.desde) where.fecha = MoreThanOrEqual(filtro.desde);
    else if (filtro.hasta) where.fecha = LessThanOrEqual(filtro.hasta);
    return this.facturasRepo
      .find({
        where,
        order: { fecha: 'DESC', creadoEn: 'DESC', lineas: { orden: 'ASC' } },
      })
      .then((facturas) => this.conPagos(facturas));
  }

  /** Agrega a cada factura lo pagado (cobros vigentes), su saldo y las salidas que cobra. */
  private async conPagos(facturas: Factura[]): Promise<Factura[]> {
    if (!facturas.length) return facturas;
    const ligadas = (await this.facturasRepo.manager.query(
      `SELECT fs.factura_id, s.id, s.numero, s.fecha FROM facturas_salidas fs JOIN salidas s ON s.id = fs.salida_id
       WHERE fs.factura_id = ANY($1::uuid[]) ORDER BY s.numero`,
      [facturas.map((f) => f.id)],
    )) as { factura_id: string; id: string; numero: number; fecha: string }[];
    const filas = (await this.facturasRepo.manager.query(
      `SELECT factura_id, SUM(monto) AS pagado FROM cobros
       WHERE estado = 'vigente' AND factura_id = ANY($1::uuid[]) GROUP BY factura_id`,
      [facturas.map((f) => f.id)],
    )) as { factura_id: string; pagado: string }[];
    const pagos = new Map(filas.map((f) => [f.factura_id, Number(f.pagado)]));
    for (const f of facturas) {
      f.salidas = ligadas.filter((s) => s.factura_id === f.id).map((s) => ({ id: s.id, numero: Number(s.numero), fecha: s.fecha }));
      f.pagado = pagos.get(f.id) ?? 0;
      f.saldo = f.estado === EstadoFactura.VIGENTE ? saldoFactura(f.total, f.pagado) : 0;
    }
    return facturas;
  }

  /**
   * Por cliente y materia prima: lo despachado (salidas de bodega, sin las que no llevan factura) contra lo facturado
   * (facturas vigentes), y lo que falta por facturar, comparando las cantidades del periodo.
   * Para saber qué salida en particular falta facturar, ver las salidas "sin factura".
   */
  async resumenClientes(filtro: FiltroResumenDto = {}): Promise<ResumenFacturacion> {
    const desde = filtro.desde ?? null;
    const hasta = filtro.hasta ?? null;
    const cliente = filtro.clienteId ?? null;
    const filas: Record<string, unknown>[] = await this.facturasRepo.manager.query(
      `WITH d AS (
         SELECT s.cliente_id, l.producto_id, SUM(l.cantidad) AS despachado
         FROM salidas s JOIN salidas_lineas l ON l.salida_id = s.id
         WHERE s.estado = 'vigente' AND s.con_factura AND ($1::date IS NULL OR s.fecha >= $1) AND ($2::date IS NULL OR s.fecha <= $2)
           AND ($3::uuid IS NULL OR s.cliente_id = $3)
         GROUP BY 1, 2
       ), f AS (
         SELECT fa.cliente_id, l.producto_id, SUM(l.cantidad) AS facturado, SUM(l.subtotal) AS monto
         FROM facturas fa JOIN facturas_lineas l ON l.factura_id = fa.id
         WHERE fa.estado = 'vigente' AND ($1::date IS NULL OR fa.fecha >= $1) AND ($2::date IS NULL OR fa.fecha <= $2)
           AND ($3::uuid IS NULL OR fa.cliente_id = $3)
         GROUP BY 1, 2
       )
       SELECT c.id AS cliente_id, c.nombre AS cliente_nombre, c.nit AS cliente_nit,
              p.id AS producto_id, p.codigo, p.nombre AS producto_nombre, p.precio_venta,
              COALESCE(d.despachado, 0) AS despachado, COALESCE(f.facturado, 0) AS facturado, COALESCE(f.monto, 0) AS monto
       FROM d FULL JOIN f ON f.cliente_id = d.cliente_id AND f.producto_id = d.producto_id
       JOIN clientes c ON c.id = COALESCE(d.cliente_id, f.cliente_id)
       JOIN productos p ON p.id = COALESCE(d.producto_id, f.producto_id)`,
      [desde, hasta, cliente],
    );
    return armarResumen(
      filas.map(
        (r): FilaResumenBruta => ({
          clienteId: String(r.cliente_id),
          clienteNombre: String(r.cliente_nombre),
          clienteNit: String(r.cliente_nit),
          productoId: String(r.producto_id),
          productoCodigo: String(r.codigo),
          productoNombre: String(r.producto_nombre),
          precioVenta: Number(r.precio_venta),
          despachado: Number(r.despachado),
          facturado: Number(r.facturado),
          montoFacturado: Number(r.monto),
        }),
      ),
    );
  }

  async findOne(id: string): Promise<Factura> {
    const factura = await this.facturasRepo.findOne({ where: { id }, order: { lineas: { orden: 'ASC' } } });
    if (!factura) throw new NotFoundException(`Factura ${id} no encontrada`);
    const [conPago] = await this.conPagos([factura]);
    return conPago!;
  }

  /**
   * Anula la factura: se conserva con su motivo, pero ya no cuenta como facturado.
   * Bloquea la factura igual que al registrar un cobro: si coinciden, el segundo espera
   * al primero, y nunca queda una factura anulada con cobros vigentes. Lo que se pagó al salir el
   * material no estorba: vuelve a ser anticipo de su salida.
   */
  async anular(id: string, motivo: string, usuario: Usuario): Promise<Factura> {
    const texto = motivo.trim();
    if (!texto) throw new BadRequestException('Escribe el motivo de la anulación');
    await this.facturasRepo.manager.transaction(async (manager) => {
      const factura = await manager.findOne(Factura, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
        loadEagerRelations: false,
      });
      if (!factura) throw new NotFoundException(`Factura ${id} no encontrada`);
      if (factura.estado !== EstadoFactura.VIGENTE) {
        throw new ConflictException(`La factura ${textoFactura(factura)} ya estaba anulada`);
      }
      await exigirMesAbierto(manager, factura.fecha, 'anular sus facturas');
      // Se suma después de bloquear, para ver el cobro que se haya registrado mientras se esperaba.
      const [{ pagado }] = (await manager.query(
        `SELECT COALESCE(SUM(monto), 0) AS pagado FROM cobros WHERE factura_id = $1 AND estado = 'vigente' AND salida_origen_id IS NULL`,
        [id],
      )) as [{ pagado: string }];
      if (Number(pagado) > 0) {
        throw new ConflictException(
          `La factura ${textoFactura(factura)} tiene cobros por ${quetzales(Number(pagado))}: anúlalos primero en Cobros a clientes`,
        );
      }
      await manager.query(
        `UPDATE cobros SET salida_id = salida_origen_id, salida_origen_id = NULL, factura_id = NULL
         WHERE factura_id = $1 AND estado = 'vigente' AND salida_origen_id IS NOT NULL`,
        [id],
      );
      await manager.update(
        Factura,
        { id },
        {
          estado: EstadoFactura.ANULADA,
          motivoAnulacion: texto,
          anuladaEn: new Date(),
          anuladaPor: { id: usuario.id },
        },
      );
    });
    return this.findOne(id);
  }
}
