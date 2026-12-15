/** Qué columnas lleva cada reporte exportado. */
import {
  textoFormaPago,
  UNIDADES,
  type Banco,
  type Cliente,
  type LineaSalida,
  type MovimientoInventario,
  type Salida,
  TIPOS_MOVIMIENTO,
  type Categoria,
  type LineaNotaEntrada,
  type NotaEntrada,
  type Producto,
} from "./api";
import type { Reporte } from "./exportar";
import { formatoCantidad, formatoDia, formatoFecha, formatoNit, formatoPrecio, formatoQuetzales, formatoSalida } from "./formato";

export const textoEstadoNota = (n: NotaEntrada) =>
  n.facturadoEn ? "Facturado" : n.estado === "liberado" ? "Liberado" : "Pendiente";

/** Una fila de Excel por cada materia prima del pedido, para poder sumar y filtrar. */
interface FilaLinea {
  nota: NotaEntrada;
  linea: LineaNotaEntrada;
  primera: boolean;
}

/**
 * Pedidos: el Excel lleva una fila por materia prima (el total del pedido solo en la
 * primera, para que no se sume dos veces); el PDF, una fila por pedido.
 */
export function reporteNotas(
  notas: NotaEntrada[],
  titulo: string,
  archivo: string,
  filtros: string[],
): Reporte<FilaLinea, NotaEntrada> {
  const filas = notas.flatMap((nota) =>
    nota.lineas.map((linea, i) => ({ nota, linea, primera: i === 0 })),
  );
  return {
    titulo,
    archivo,
    filtros,
    excel: {
      filas,
      columnas: [
        { titulo: "N.º de pedido", valor: (f) => f.nota.numeroPedido, ancho: 15 },
        { titulo: "Fecha del pedido", valor: (f) => formatoDia(f.nota.fechaPedido), ancho: 15 },
        { titulo: "Registrado", valor: (f) => formatoFecha(f.nota.creadoEn), ancho: 17 },
        { titulo: "Estado", valor: (f) => textoEstadoNota(f.nota), ancho: 11 },
        { titulo: "Proveedor", valor: (f) => f.nota.proveedor, ancho: 18 },
        { titulo: "Lugar de entrega", valor: (f) => f.nota.lugarEntrega, ancho: 28 },
        { titulo: "Código", valor: (f) => f.linea.producto.codigo, ancho: 10 },
        { titulo: "Materia prima", valor: (f) => f.linea.producto.nombre, ancho: 32 },
        { titulo: "Cantidad", valor: (f) => f.linea.cantidad, tipo: "numero", ancho: 10 },
        { titulo: "Precio c/u", valor: (f) => f.linea.precioUnitario, tipo: "precio", ancho: 12 },
        { titulo: "Subtotal", valor: (f) => f.linea.subtotal, tipo: "dinero", ancho: 14, total: true },
        { titulo: "Total del pedido", valor: (f) => (f.primera ? f.nota.total : null), tipo: "dinero", ancho: 15 },
        { titulo: "Forma de pago", valor: (f) => textoFormaPago(f.nota.formaPago), ancho: 15 },
        { titulo: "Banco", valor: (f) => f.nota.banco, ancho: 14 },
        { titulo: "Cuenta", valor: (f) => f.nota.cuenta, ancho: 26 },
        { titulo: "Autorización", valor: (f) => f.nota.autorizacion, ancho: 20 },
        { titulo: "Liberado", valor: (f) => (f.nota.liberadoEn ? formatoFecha(f.nota.liberadoEn) : null), ancho: 17 },
        { titulo: "N.º de factura", valor: (f) => f.nota.facturaNumero, ancho: 18 },
        { titulo: "Fecha de factura", valor: (f) => (f.nota.facturaFecha ? formatoDia(f.nota.facturaFecha) : null), ancho: 15 },
      ],
    },
    pdf: {
      filas: notas,
      columnas: [
        { titulo: "Pedido", valor: (n) => `${n.numeroPedido}\n${formatoDia(n.fechaPedido)}` },
        {
          titulo: "Materia prima",
          valor: (n) =>
            n.lineas
              .map((l) => `${l.producto.nombre}\n   ${l.cantidad.toLocaleString("es-GT")} × ${formatoPrecio(l.precioUnitario)} = ${formatoQuetzales(l.subtotal)}`)
              .join("\n"),
        },
        { titulo: "Lugar de entrega", valor: (n) => n.lugarEntrega },
        { titulo: "Total", valor: (n) => n.total, tipo: "dinero", total: true },
        { titulo: "Pago", valor: (n) => `${textoFormaPago(n.formaPago)} · ${n.banco}\n${n.autorizacion}` },
        {
          titulo: "Estado",
          valor: (n) =>
            n.facturadoEn
              ? `Facturado\n${n.facturaNumero ?? ""}${n.facturaFecha ? `\n${formatoDia(n.facturaFecha)}` : ""}`
              : n.liberadoEn
                ? `Liberado\n${formatoFecha(n.liberadoEn)}`
                : "Pendiente",
        },
      ],
    },
  };
}

const textoUnidad = (u: Producto["unidad"]) => UNIDADES.find((x) => x.valor === u)?.texto ?? u;

export function reporteMateriaPrima(productos: Producto[], filtros: string[]): Reporte<Producto> {
  return {
    titulo: "Materia prima",
    archivo: "materia-prima",
    filtros,
    excel: {
      filas: productos,
      columnas: [
        { titulo: "Código", valor: (p) => p.codigo, ancho: 10 },
        { titulo: "Nombre", valor: (p) => p.nombre, ancho: 36 },
        { titulo: "Categoría", valor: (p) => p.categoria?.nombre ?? "Sin categoría", ancho: 14 },
        { titulo: "Unidad", valor: (p) => textoUnidad(p.unidad), ancho: 16 },
        { titulo: "Precio costo", valor: (p) => p.precioCompra, tipo: "precio", ancho: 13 },
        { titulo: "Precio venta", valor: (p) => p.precioVenta, tipo: "precio", ancho: 13 },
        { titulo: "Ganancia", valor: (p) => Math.round((p.precioVenta - p.precioCompra) * 100) / 100, tipo: "dinero", ancho: 12 },
        {
          titulo: "Ganancia %",
          valor: (p) => (p.precioCompra > 0 ? `${(((p.precioVenta - p.precioCompra) / p.precioCompra) * 100).toFixed(1)} %` : "—"),
          ancho: 11,
        },
        { titulo: "Stock", valor: (p) => p.stock, tipo: "numero", ancho: 9 },
        { titulo: "Stock mínimo", valor: (p) => p.stockMinimo, tipo: "numero", ancho: 12 },
        { titulo: "Estado", valor: (p) => (p.activo ? "Activa" : "Desactivada"), ancho: 12 },
      ],
    },
  };
}

export function reporteBancos(bancos: Banco[]): Reporte<Banco> {
  return {
    titulo: "Bancos",
    archivo: "bancos",
    filtros: bancos.some((b) => !b.activo) ? ["El total incluye bancos desactivados"] : [],
    excel: {
      filas: bancos,
      columnas: [
        { titulo: "Banco", valor: (b) => b.nombre, ancho: 30 },
        { titulo: "Cantidad", valor: (b) => b.cantidad, tipo: "dinero", ancho: 18, total: true },
        { titulo: "Estado", valor: (b) => (b.activo ? "Activo" : "Desactivado"), ancho: 13 },
      ],
    },
  };
}

export function reporteCategorias(categorias: Categoria[]): Reporte<Categoria> {
  return {
    titulo: "Categorías",
    archivo: "categorias",
    excel: {
      filas: categorias,
      columnas: [
        { titulo: "Categoría", valor: (c) => c.nombre, ancho: 22 },
        { titulo: "Descripción", valor: (c) => c.descripcion, ancho: 45 },
        { titulo: "Materia prima", valor: (c) => c.totalProductos, tipo: "numero", ancho: 14, total: true },
        { titulo: "Estado", valor: (c) => (c.activo ? "Activa" : "Desactivada"), ancho: 13 },
      ],
    },
  };
}

export function reporteClientes(clientes: Cliente[]): Reporte<Cliente> {
  return {
    titulo: "Clientes",
    archivo: "clientes",
    excel: {
      filas: clientes,
      columnas: [
        { titulo: "Cliente", valor: (c) => c.nombre, ancho: 32 },
        { titulo: "NIT", valor: (c) => formatoNit(c.nit), ancho: 16 },
        { titulo: "Teléfono", valor: (c) => c.telefono ?? "", ancho: 16 },
        { titulo: "Dirección", valor: (c) => c.direccion ?? "", ancho: 45 },
        { titulo: "Estado", valor: (c) => (c.activo ? "Activo" : "Desactivado"), ancho: 13 },
      ],
    },
  };
}

/** Salidas: el Excel lleva una fila por materia prima; el PDF, una fila por salida. */
export function reporteSalidas(
  salidas: Salida[],
  filtros: string[],
): Reporte<{ salida: Salida; linea: LineaSalida }, Salida> {
  return {
    titulo: "Salidas de bodega",
    archivo: "salidas-bodega",
    filtros,
    excel: {
      filas: salidas.flatMap((salida) => salida.lineas.map((linea) => ({ salida, linea }))),
      columnas: [
        { titulo: "N.º de salida", valor: (f) => formatoSalida(f.salida.numero), ancho: 13 },
        { titulo: "Fecha", valor: (f) => formatoDia(f.salida.fecha), ancho: 12 },
        { titulo: "Cliente", valor: (f) => f.salida.cliente.nombre, ancho: 30 },
        { titulo: "NIT", valor: (f) => formatoNit(f.salida.cliente.nit), ancho: 14 },
        { titulo: "Código", valor: (f) => f.linea.producto.codigo, ancho: 10 },
        { titulo: "Materia prima", valor: (f) => f.linea.producto.nombre, ancho: 28 },
        { titulo: "Cantidad", valor: (f) => f.linea.cantidad, tipo: "numero", ancho: 10, total: true },
        { titulo: "Observaciones", valor: (f) => f.salida.observaciones, ancho: 30 },
        { titulo: "Registró", valor: (f) => f.salida.registradoPor.nombre, ancho: 18 },
      ],
    },
    pdf: {
      filas: salidas,
      columnas: [
        { titulo: "Salida", valor: (s) => `${formatoSalida(s.numero)}\n${formatoDia(s.fecha)}` },
        { titulo: "Cliente", valor: (s) => `${s.cliente.nombre}\nNIT ${formatoNit(s.cliente.nit)}` },
        {
          titulo: "Materia prima",
          valor: (s) => s.lineas.map((l) => `${formatoCantidad(l.cantidad)} · ${l.producto.nombre}`).join("\n"),
        },
        { titulo: "Observaciones", valor: (s) => s.observaciones ?? "" },
        { titulo: "Registró", valor: (s) => s.registradoPor.nombre },
      ],
    },
  };
}

const textoTipo = (t: MovimientoInventario["tipo"]) => TIPOS_MOVIMIENTO.find((x) => x.valor === t)?.texto ?? t;

/** Detalle de un movimiento: de qué pedido, salida o conteo viene. */
export function detalleMovimiento(m: MovimientoInventario): string {
  if (m.nota) return `Pedido ${m.nota.numeroPedido}`;
  if (m.salida) return `${formatoSalida(m.salida.numero)} · ${m.salida.cliente.nombre}`;
  return m.motivo ?? "";
}

export function reporteMovimientos(movimientos: MovimientoInventario[], filtros: string[]): Reporte<MovimientoInventario> {
  return {
    titulo: "Movimientos de inventario",
    archivo: "movimientos-inventario",
    filtros,
    excel: {
      filas: movimientos,
      columnas: [
        { titulo: "Fecha", valor: (m) => formatoDia(m.fecha), ancho: 12 },
        { titulo: "Código", valor: (m) => m.producto.codigo, ancho: 10 },
        { titulo: "Materia prima", valor: (m) => m.producto.nombre, ancho: 28 },
        { titulo: "Tipo", valor: (m) => textoTipo(m.tipo), ancho: 24 },
        { titulo: "Detalle", valor: (m) => detalleMovimiento(m), ancho: 34 },
        { titulo: "Entra", valor: (m) => (m.cantidad > 0 ? m.cantidad : null), tipo: "numero", ancho: 10, total: true },
        { titulo: "Sale", valor: (m) => (m.cantidad < 0 ? -m.cantidad : null), tipo: "numero", ancho: 10, total: true },
        { titulo: "Existencia", valor: (m) => m.stockResultante, tipo: "numero", ancho: 11 },
        { titulo: "Usuario", valor: (m) => m.usuario?.nombre ?? "", ancho: 18 },
      ],
    },
  };
}
