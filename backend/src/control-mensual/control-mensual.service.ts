import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { hoyGuatemala } from '../common/fechas.js';
import { exigirMesAbierto } from '../common/cierres.js';
import { Producto } from '../productos/entities/producto.entity.js';
import type { Usuario } from '../usuarios/entities/usuario.entity.js';
import {
  calcularFila,
  costoPromedio,
  finDeMes,
  restanteAnterior,
  valorizar,
  type CompraMes,
  type FilaControl,
  type FuenteCosto,
} from './calculo.js';
import type { GuardarPendientesDto } from './dto/guardar-pendientes.dto.js';
import { PendienteInicial } from './entities/pendiente-inicial.entity.js';

export interface ProductoControl extends FilaControl {
  id: string;
  codigo: string;
  nombre: string;
  unidad: string;
  /** El restante de este mes es el que fijó el administrador. */
  restanteFijado: boolean;
  /** Costo por unidad con que se valoriza (null: sin costo). */
  costo: number | null;
  fuenteCosto: FuenteCosto;
  /** Inventario final × costo, en Q. */
  valorFinal: number;
  /** Pendiente de facturación × costo, en Q. */
  valorPendiente: number;
}

export interface CategoriaControl {
  id: string | null;
  nombre: string;
  productos: ProductoControl[];
}

export interface ControlMensual {
  mes: string;
  desde: string;
  hasta: string;
  categorias: CategoriaControl[];
  /** Totales de la valorización, en Q. */
  valorFinal: number;
  valorPendiente: number;
}

const n = (v: unknown) => Number(v ?? 0);

@Injectable()
export class ControlMensualService {
  constructor(
    @InjectRepository(Producto)
    private readonly productosRepo: Repository<Producto>,
    @InjectRepository(PendienteInicial)
    private readonly pendientesRepo: Repository<PendienteInicial>,
  ) {}

  private validarMes(mes: string) {
    if (mes > hoyGuatemala().slice(0, 7)) throw new BadRequestException('El mes no puede ser futuro');
  }

  async calcular(mes: string): Promise<ControlMensual> {
    this.validarMes(mes);
    const desde = `${mes}-01`;
    const hasta = finDeMes(mes);
    const q = this.productosRepo.manager;

    const [productos, movimientos, facturadoMes, sinFacturaMes, historia, iniciales, compras] = await Promise.all([
      this.productosRepo.find({ relations: { categoria: true }, loadEagerRelations: false, order: { codigo: 'ASC' } }),
      // Un ajuste con fecha del día 1 es el conteo de inicio de mes: cuenta como inicial.
      q.query(
        `SELECT producto_id,
           SUM(cantidad) FILTER (WHERE fecha < $1 OR (tipo = 'ajuste' AND fecha = $1)) AS inicial,
           SUM(cantidad) FILTER (WHERE tipo = 'compra' AND fecha >= $1) AS compras,
           -SUM(cantidad) FILTER (WHERE tipo = 'salida' AND fecha >= $1) AS ventas,
           SUM(cantidad) FILTER (WHERE tipo = 'ajuste' AND fecha > $1) AS ajustes
         FROM movimientos_inventario WHERE fecha <= $2 GROUP BY producto_id`,
        [desde, hasta],
      ) as Promise<Record<string, unknown>[]>,
      q.query(
        `SELECT l.producto_id, SUM(l.cantidad) AS facturado
         FROM facturas_lineas l JOIN facturas f ON f.id = l.factura_id
         WHERE f.estado = 'vigente' AND f.fecha BETWEEN $1 AND $2 GROUP BY l.producto_id`,
        [desde, hasta],
      ) as Promise<Record<string, unknown>[]>,
      q.query(
        `SELECT l.producto_id, SUM(l.cantidad) AS cantidad
         FROM salidas_lineas l JOIN salidas s ON s.id = l.salida_id
         WHERE s.estado = 'vigente' AND NOT s.con_factura AND s.fecha BETWEEN $1 AND $2 GROUP BY l.producto_id`,
        [desde, hasta],
      ) as Promise<Record<string, unknown>[]>,
      // Ventas (sin las que no llevan factura) y facturado de cada mes anterior, para arrastrar el restante.
      q.query(
        `SELECT producto_id, mes, SUM(ventas) AS ventas, SUM(facturado) AS facturado FROM (
           SELECT producto_id, to_char(fecha, 'YYYY-MM') AS mes, -cantidad AS ventas, 0 AS facturado
             FROM movimientos_inventario WHERE tipo = 'salida' AND fecha < $1
           UNION ALL
           SELECT l.producto_id, to_char(s.fecha, 'YYYY-MM'), -l.cantidad, 0
             FROM salidas_lineas l JOIN salidas s ON s.id = l.salida_id
             WHERE s.estado = 'vigente' AND NOT s.con_factura AND s.fecha < $1
           UNION ALL
           SELECT l.producto_id, to_char(f.fecha, 'YYYY-MM'), 0, l.cantidad
             FROM facturas_lineas l JOIN facturas f ON f.id = l.factura_id
             WHERE f.estado = 'vigente' AND f.fecha < $1
         ) x GROUP BY producto_id, mes`,
        [desde],
      ) as Promise<Record<string, unknown>[]>,
      this.pendientesRepo.find(),
      // Lo comprado (pedidos liberados) cada mes hasta este, para el costo promedio.
      q.query(
        `SELECT l.producto_id, to_char(m.fecha, 'YYYY-MM') AS mes, SUM(l.cantidad) AS cantidad, SUM(l.subtotal) AS importe
         FROM notas_entrada_lineas l
         JOIN (SELECT DISTINCT nota_id, fecha FROM movimientos_inventario
               WHERE tipo = 'compra' AND nota_id IS NOT NULL AND fecha <= $1) m ON m.nota_id = l.nota_id
         GROUP BY l.producto_id, mes`,
        [hasta],
      ) as Promise<Record<string, unknown>[]>,
    ]);
    const comprasPorProducto = new Map<string, CompraMes[]>();
    for (const r of compras) {
      const id = String(r.producto_id);
      comprasPorProducto.set(id, [...(comprasPorProducto.get(id) ?? []), { mes: String(r.mes), cantidad: n(r.cantidad), importe: n(r.importe) }]);
    }

    const movPorProducto = new Map(movimientos.map((r) => [String(r.producto_id), r]));
    const factPorProducto = new Map(facturadoMes.map((r) => [String(r.producto_id), n(r.facturado)]));
    const sinFacturaPorProducto = new Map(sinFacturaMes.map((r) => [String(r.producto_id), n(r.cantidad)]));
    const inicialPorProducto = new Map(iniciales.map((p) => [p.productoId, p]));
    const historiaPorProducto = new Map<string, { mes: string; ventas: number; facturado: number }[]>();
    for (const r of historia) {
      const id = String(r.producto_id);
      const lista = historiaPorProducto.get(id) ?? [];
      lista.push({ mes: String(r.mes), ventas: n(r.ventas), facturado: n(r.facturado) });
      historiaPorProducto.set(id, lista);
    }

    const categorias = new Map<string, CategoriaControl & { orden: string }>();
    for (const p of productos) {
      const m = movPorProducto.get(p.id);
      const inicial = inicialPorProducto.get(p.id);
      const fila = calcularFila(
        { inicial: n(m?.inicial), compras: n(m?.compras), ventas: n(m?.ventas), ajustes: n(m?.ajustes) },
        factPorProducto.get(p.id) ?? 0,
        restanteAnterior(mes, historiaPorProducto.get(p.id) ?? [], inicial),
        sinFacturaPorProducto.get(p.id) ?? 0,
      );
      // Las desactivadas solo salen si tienen algo que mostrar.
      const vacia = Object.values(fila).every((v) => v === 0);
      if (!p.activo && vacia) continue;

      const clave = p.categoria?.id ?? '';
      if (!categorias.has(clave)) {
        categorias.set(clave, {
          id: p.categoria?.id ?? null,
          nombre: p.categoria?.nombre ?? 'Sin categoría',
          // En el orden de su primera materia prima (el de la hoja); "Sin categoría" al final.
          orden: p.categoria ? p.codigo : '\uffff',
          productos: [],
        });
      }
      const { costo, fuente } = costoPromedio(mes, comprasPorProducto.get(p.id) ?? [], Number(p.precioCompra));
      categorias.get(clave)!.productos.push({
        id: p.id,
        codigo: p.codigo,
        nombre: p.nombre,
        unidad: p.unidad?.nombre ?? '',
        ...fila,
        restanteFijado: inicial?.mes === mes,
        costo,
        fuenteCosto: fuente,
        valorFinal: valorizar(fila.final, costo),
        valorPendiente: valorizar(fila.pendiente, costo),
      });
    }

    const lista = [...categorias.values()]
      .sort((a, b) => a.orden.localeCompare(b.orden))
      .map(({ orden: _orden, ...c }) => c);
    // Totales en centavos para no acumular errores de coma flotante.
    const sumar = (k: 'valorFinal' | 'valorPendiente') =>
      lista.flatMap((c) => c.productos).reduce((s, p) => s + Math.round(p[k] * 100), 0) / 100;
    return { mes, desde, hasta, categorias: lista, valorFinal: sumar('valorFinal'), valorPendiente: sumar('valorPendiente') };
  }

  /** Restantes iniciales fijados (para el formulario). */
  listarPendientes(): Promise<PendienteInicial[]> {
    return this.pendientesRepo.find();
  }

  /** Fija (o quita, con cantidad vacía) el restante inicial de varias materias primas desde un mes. */
  async guardarPendientes(dto: GuardarPendientesDto, usuario: Usuario): Promise<PendienteInicial[]> {
    this.validarMes(dto.mes);
    const ids = [...new Set(dto.valores.map((v) => v.productoId))];
    if (ids.length !== dto.valores.length) throw new BadRequestException('Hay materias primas repetidas');
    const existen = await this.productosRepo.count({ where: { id: In(ids) } });
    if (existen !== ids.length) throw new NotFoundException('Alguna materia prima no existe');

    await this.pendientesRepo.manager.transaction(async (m) => {
      await exigirMesAbierto(m, `${dto.mes}-01`, 'cambiar sus restantes iniciales');
      const repo = m.getRepository(PendienteInicial);
      const quitar = dto.valores.filter((v) => v.cantidad == null).map((v) => v.productoId);
      if (quitar.length) await repo.delete({ productoId: In(quitar) });
      const poner = dto.valores.filter((v) => v.cantidad != null);
      if (poner.length) {
        await repo.upsert(
          poner.map((v) => ({ productoId: v.productoId, mes: dto.mes, cantidad: v.cantidad!, usuario: { id: usuario.id } })),
          ['productoId'],
        );
      }
    });
    return this.listarPendientes();
  }
}
