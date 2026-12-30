/** Qué columnas lleva cada reporte exportado. */
import {
  textoFormaPago,
  type Banco,
  type HistorialBanco,
  type MovimientoBanco,
  textoMovimientoBanco,
  type Cliente,
  type ClienteResumen,
  type ProductoResumen,
  type Factura,
  type LineaFactura,
  type LineaSalida,
  type MovimientoInventario,
  type Salida,
  esAnulacion,
  textoMovimiento,
  type Categoria,
  type LineaNotaEntrada,
  type NotaEntrada,
  type Producto,
  type Unidad,
} from "./api";
import { diasRestantes, textoProductos, vencimientoAbasto } from "./abasto";
import type { Reporte } from "./exportar";
import { pendienteLinea, textoFacturaSalida, textoPagado, textoPagoSalida } from "./salida";
import { formatoCantidad, formatoDia, formatoFactura, formatoFecha, formatoNit, formatoPrecio, formatoQuetzales, formatoSalida } from "./formato";

export const textoEstadoNota = (n: NotaEntrada) =>
  n.facturadoEn ? "Facturado" : n.estado === "liberado" ? "Liberado" : "Por recoger";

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
        { titulo: "Piloto", valor: (f) => f.nota.piloto, ancho: 24 },
        { titulo: "Placa", valor: (f) => f.nota.placa, ancho: 12 },
        { titulo: "Destino", valor: (f) => f.nota.destino, ancho: 26 },
        { titulo: "N.º de factura", valor: (f) => f.nota.facturaNumero, ancho: 18 },
        { titulo: "SAP", valor: (f) => f.nota.facturaSap, ancho: 16 },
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
        {
          titulo: "Entrega",
          valor: (n) => (n.piloto ? `${n.lugarEntrega}\nRecogió: ${n.piloto} · ${n.placa ?? ""}\nDestino: ${n.destino ?? ""}` : n.lugarEntrega),
        },
        { titulo: "Total", valor: (n) => n.total, tipo: "dinero", total: true },
        { titulo: "Pago", valor: (n) => `${textoFormaPago(n.formaPago)} · ${n.banco}\n${n.autorizacion}` },
        {
          titulo: "Estado",
          valor: (n) =>
            n.facturadoEn
              ? `Facturado\n${n.facturaNumero ?? ""}${n.facturaSap ? `\nSAP ${n.facturaSap}` : ""}${n.facturaFecha ? `\n${formatoDia(n.facturaFecha)}` : ""}`
              : n.liberadoEn
                ? `Liberado\n${formatoFecha(n.liberadoEn)}`
                : "Por recoger",
        },
      ],
    },
  };
}


/** Las mismas columnas que la hoja de "Reporte de abasto". */
export function reporteAbasto(notas: NotaEntrada[], hoy: string, filtros: string[]): Reporte<NotaEntrada> {
  const dia = (f: string | null) => (f ? formatoDia(f) : null);
  return {
    titulo: "Reporte de abasto",
    archivo: "reporte-abasto",
    filtros,
    excel: {
      filas: notas,
      columnas: [
        { titulo: "Fecha de solicitud", valor: (n) => formatoDia(n.fechaPedido), ancho: 13 },
        { titulo: "N.º autorización", valor: (n) => n.autorizacion, ancho: 20 },
        { titulo: "Fecha de factura", valor: (n) => dia(n.facturaFecha), ancho: 13 },
        { titulo: "N.º de factura", valor: (n) => n.facturaNumero, ancho: 14 },
        { titulo: "Monto", valor: (n) => n.total, tipo: "dinero", ancho: 15, total: true },
        { titulo: "Días de gracia", valor: (n) => (n.facturaFecha ? n.diasGracia : null), tipo: "numero", ancho: 10 },
        { titulo: "Vencimiento", valor: (n) => dia(vencimientoAbasto(n)), ancho: 13 },
        { titulo: "Fecha de hoy", valor: () => formatoDia(hoy), ancho: 13 },
        { titulo: "Días restantes", valor: (n) => (n.pagadoEn ? null : diasRestantes(n, hoy)), tipo: "numero", ancho: 10 },
        { titulo: "Producto", valor: (n) => textoProductos(n), ancho: 30 },
        { titulo: "N.º pedido", valor: (n) => n.numeroPedido, ancho: 13 },
        { titulo: "Fecha de pago", valor: (n) => dia(n.pagoFecha), ancho: 13 },
        { titulo: "Interés", valor: (n) => n.pagoInteres, tipo: "dinero", ancho: 13, total: true },
      ],
    },
  };
}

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
        { titulo: "Unidad", valor: (p) => p.unidad?.nombre ?? "", ancho: 16 },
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

    excel: {
      filas: bancos,
      columnas: [
        { titulo: "Banco", valor: (b) => b.nombre, ancho: 30 },
        { titulo: "Cuenta", valor: (b) => b.cuenta, ancho: 30 },
        { titulo: "Saldo", valor: (b) => b.saldo, tipo: "dinero", ancho: 18 },
        { titulo: "Estado", valor: (b) => (b.activo ? "Activo" : "Desactivado"), ancho: 13 },
      ],
    },
  };
}

/** Del más antiguo al más reciente, como un estado de cuenta. */
export function reporteHistorialBanco(h: HistorialBanco, filtros: string[]): Reporte<MovimientoBanco> {
  const q = (v: number | null) => (v === null ? "Sin anotar" : formatoQuetzales(v));
  return {
    titulo: `Historial de ${h.banco.nombre}`,
    archivo: "historial-banco",
    filtros: [`Cuenta: ${h.banco.cuenta}`, ...filtros, `Saldo anterior: ${q(h.saldoAnterior)}`, `Saldo final: ${q(h.saldoFinal)}`],
    excel: {
      filas: h.movimientos,
      columnas: [
        { titulo: "Fecha", valor: (m) => formatoDia(m.fecha), ancho: 13 },
        { titulo: "Movimiento", valor: (m) => textoMovimientoBanco(m), ancho: 28 },
        { titulo: "Detalle", valor: (m) => [m.detalle, m.anulado ? `Anulado: ${m.motivoAnulacion ?? ""}` : null].filter(Boolean).join(" · "), ancho: 36 },
        { titulo: "N.º doc.", valor: (m) => m.referencia, ancho: 16 },
        { titulo: "Interés incluido", valor: (m) => m.interes, tipo: "dinero", ancho: 14 },
        { titulo: "Registró", valor: (m) => m.usuario, ancho: 20 },
        { titulo: "Cambio", valor: (m) => m.cambio, tipo: "dinero", ancho: 16 },
        { titulo: "Saldo", valor: (m) => m.saldo, tipo: "dinero", ancho: 16 },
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

export function reporteUnidades(unidades: Unidad[]): Reporte<Unidad> {
  return {
    titulo: "Unidades de medida",
    archivo: "unidades-medida",
    excel: {
      filas: unidades,
      columnas: [
        { titulo: "Unidad", valor: (u) => u.nombre, ancho: 22 },
        { titulo: "Plural", valor: (u) => u.plural, ancho: 22 },
        { titulo: "Materia prima", valor: (u) => u.totalProductos, tipo: "numero", ancho: 14, total: true },
        { titulo: "Estado", valor: (u) => (u.activo ? "Activa" : "Desactivada"), ancho: 13 },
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

/** Salidas: el Excel lleva una fila por materia prima; el PDF, una fila por salida. Las anuladas no suman. */
export function reporteSalidas(
  salidas: Salida[],
  filtros: string[],
): Reporte<{ salida: Salida; linea: LineaSalida }, Salida> {
  const vigente = (s: Salida) => s.estado === "vigente";
  return {
    titulo: "Salidas de bodega",
    archivo: "salidas-bodega",
    filtros: [...filtros, ...(salidas.some((s) => !vigente(s)) ? ["Las anuladas no suman en los totales"] : [])],
    excel: {
      filas: salidas.flatMap((salida) => salida.lineas.map((linea) => ({ salida, linea }))),
      columnas: [
        { titulo: "N.º de salida", valor: (f) => formatoSalida(f.salida.numero), ancho: 13 },
        { titulo: "Fecha", valor: (f) => formatoDia(f.salida.fecha), ancho: 12 },
        { titulo: "Estado", valor: (f) => (vigente(f.salida) ? "Vigente" : "Anulada"), ancho: 10 },
        { titulo: "Cliente", valor: (f) => f.salida.cliente.nombre, ancho: 30 },
        { titulo: "NIT", valor: (f) => formatoNit(f.salida.cliente.nit), ancho: 14 },
        { titulo: "Código", valor: (f) => f.linea.producto.codigo, ancho: 10 },
        { titulo: "Materia prima", valor: (f) => f.linea.producto.nombre, ancho: 28 },
        { titulo: "Cantidad", valor: (f) => (vigente(f.salida) ? f.linea.cantidad : null), tipo: "numero", ancho: 10, total: true },
        { titulo: "Precio c/u", valor: (f) => f.linea.precioUnitario, tipo: "precio", ancho: 12 },
        { titulo: "Subtotal", valor: (f) => (vigente(f.salida) ? f.linea.subtotal : null), tipo: "dinero", ancho: 15, total: true },
        { titulo: "Forma de pago", valor: (f) => textoPagoSalida(f.salida), ancho: 15 },
        { titulo: "Pago", valor: (f) => textoPagado(f.salida), ancho: 28 },
        { titulo: "Cantidad anulada", valor: (f) => (vigente(f.salida) ? null : f.linea.cantidad), tipo: "numero", ancho: 16 },
        { titulo: "Factura", valor: (f) => (vigente(f.salida) ? textoFacturaSalida(f.salida) : ""), ancho: 18 },
        { titulo: "Facturado", valor: (f) => (vigente(f.salida) && f.salida.conFactura ? f.linea.facturado : null), tipo: "numero", ancho: 11, total: true },
        { titulo: "Falta facturar", valor: (f) => (vigente(f.salida) && f.salida.conFactura ? pendienteLinea(f.linea) : null), tipo: "numero", ancho: 14, total: true },
        { titulo: "Motivo de anulación", valor: (f) => f.salida.motivoAnulacion, ancho: 30 },
        { titulo: "Observaciones", valor: (f) => f.salida.observaciones, ancho: 30 },
        { titulo: "Registró", valor: (f) => f.salida.registradoPor.nombre, ancho: 18 },
      ],
    },
    pdf: {
      filas: salidas,
      columnas: [
        { titulo: "Salida", valor: (s) => `${formatoSalida(s.numero)}\n${formatoDia(s.fecha)}${vigente(s) ? "" : "\nANULADA"}` },
        { titulo: "Cliente", valor: (s) => `${s.cliente.nombre}\nNIT ${formatoNit(s.cliente.nit)}` },
        {
          titulo: "Materia prima",
          valor: (s) => s.lineas.map((l) => `${formatoCantidad(l.cantidad)} · ${l.producto.nombre}`).join("\n"),
        },
        { titulo: "Total", valor: (s) => (vigente(s) ? s.total : null), tipo: "dinero", total: true },
        { titulo: "Pago", valor: (s) => [textoPagoSalida(s), textoPagado(s)].filter(Boolean).join("\n") },
        { titulo: "Factura", valor: (s) => (vigente(s) ? textoFacturaSalida(s) : "") },
        { titulo: "Observaciones", valor: (s) => [s.observaciones, s.motivoAnulacion && `Motivo de anulación: ${s.motivoAnulacion}`].filter(Boolean).join("\n") },
        { titulo: "Registró", valor: (s) => s.registradoPor.nombre },
      ],
    },
  };
}

/** Detalle de un movimiento: de qué pedido, salida o conteo viene. */
export function detalleMovimiento(m: MovimientoInventario): string {
  if (m.nota) return `Pedido ${m.nota.numeroPedido}`;
  if (m.salida) {
    const salida = `${formatoSalida(m.salida.numero)} · ${m.salida.cliente.nombre}`;
    return esAnulacion(m) && m.motivo ? `${salida} · ${m.motivo}` : salida;
  }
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
        { titulo: "Tipo", valor: (m) => textoMovimiento(m), ancho: 24 },
        { titulo: "Detalle", valor: (m) => detalleMovimiento(m), ancho: 34 },
        { titulo: "Entra", valor: (m) => (m.cantidad > 0 ? m.cantidad : null), tipo: "numero", ancho: 10, total: true },
        { titulo: "Sale", valor: (m) => (m.cantidad < 0 ? -m.cantidad : null), tipo: "numero", ancho: 10, total: true },
        { titulo: "Existencia", valor: (m) => m.stockResultante, tipo: "numero", ancho: 11 },
        { titulo: "Usuario", valor: (m) => m.usuario?.nombre ?? "", ancho: 18 },
      ],
    },
  };
}

/** Facturas a clientes: el Excel lleva una fila por materia prima; el PDF, una por factura. Las anuladas no suman. */
export function reporteFacturas(
  facturas: Factura[],
  filtros: string[],
): Reporte<{ factura: Factura; linea: LineaFactura; primera: boolean }, Factura> {
  const vigente = (f: Factura) => f.estado === "vigente";
  return {
    titulo: "Facturas a clientes",
    archivo: "facturas-clientes",
    filtros: [...filtros, ...(facturas.some((f) => !vigente(f)) ? ["Las anuladas no suman en los totales"] : [])],
    excel: {
      filas: facturas.flatMap((factura) => factura.lineas.map((linea, i) => ({ factura, linea, primera: i === 0 }))),
      columnas: [
        { titulo: "Factura", valor: (f) => formatoFactura(f.factura), ancho: 16 },
        { titulo: "Fecha", valor: (f) => formatoDia(f.factura.fecha), ancho: 12 },
        { titulo: "Estado", valor: (f) => (vigente(f.factura) ? "Vigente" : "Anulada"), ancho: 10 },
        { titulo: "Cliente", valor: (f) => f.factura.cliente.nombre, ancho: 30 },
        { titulo: "NIT", valor: (f) => formatoNit(f.factura.cliente.nit), ancho: 14 },
        { titulo: "Facturada a nombre de", valor: (f) => f.factura.aNombreDe ?? f.factura.cliente.nombre, ancho: 30 },
        { titulo: "NIT de la factura", valor: (f) => formatoNit(f.factura.aNombreNit ?? f.factura.cliente.nit), ancho: 16 },
        { titulo: "Código", valor: (f) => f.linea.producto.codigo, ancho: 10 },
        { titulo: "Materia prima", valor: (f) => f.linea.producto.nombre, ancho: 28 },
        { titulo: "Cantidad", valor: (f) => (vigente(f.factura) ? f.linea.cantidad : null), tipo: "numero", ancho: 10, total: true },
        { titulo: "Precio c/u", valor: (f) => f.linea.precioUnitario, tipo: "precio", ancho: 12 },
        { titulo: "Subtotal", valor: (f) => (vigente(f.factura) ? f.linea.subtotal : null), tipo: "dinero", ancho: 14, total: true },
        { titulo: "Total factura", valor: (f) => (f.primera ? f.factura.total : null), tipo: "dinero", ancho: 14 },
        { titulo: "Saldo por cobrar", valor: (f) => (f.primera && vigente(f.factura) ? f.factura.saldo : null), tipo: "dinero", ancho: 14 },
        { titulo: "Observaciones", valor: (f) => f.factura.observaciones, ancho: 28 },
        { titulo: "Motivo de anulación", valor: (f) => f.factura.motivoAnulacion, ancho: 28 },
        { titulo: "Registró", valor: (f) => f.factura.registradoPor.nombre, ancho: 18 },
      ],
    },
    pdf: {
      filas: facturas,
      columnas: [
        { titulo: "Factura", valor: (f) => `${formatoFactura(f)}\n${formatoDia(f.fecha)}${vigente(f) ? "" : "\nANULADA"}` },
        { titulo: "Cliente", valor: (f) => `${f.cliente.nombre}\nNIT ${formatoNit(f.cliente.nit)}${f.aNombreDe ? `\nA nombre de ${f.aNombreDe}, NIT ${formatoNit(f.aNombreNit ?? "")}` : ""}` },
        {
          titulo: "Materia prima",
          valor: (f) =>
            f.lineas
              .map((l) => `${l.producto.nombre}\n   ${formatoCantidad(l.cantidad)} × ${formatoPrecio(l.precioUnitario)} = ${formatoQuetzales(l.subtotal)}`)
              .join("\n"),
        },
        { titulo: "Total", valor: (f) => (vigente(f) ? f.total : null), tipo: "dinero", total: true },
      ],
    },
  };
}

/** Despachado contra facturado por cliente: una fila por cliente y materia prima. */
export function reporteResumenClientes(
  clientes: ClienteResumen[],
  filtros: string[],
): Reporte<{ cliente: ClienteResumen; producto: ProductoResumen }> {
  return {
    titulo: "Despachado y facturado por cliente",
    archivo: "facturado-por-cliente",
    filtros: [...filtros, "Por facturar en Q: a precio de venta actual"],
    excel: {
      filas: clientes.flatMap((cliente) => cliente.productos.map((producto) => ({ cliente, producto }))),
      columnas: [
        { titulo: "Cliente", valor: (f) => f.cliente.nombre, ancho: 30 },
        { titulo: "NIT", valor: (f) => formatoNit(f.cliente.nit), ancho: 14 },
        { titulo: "Código", valor: (f) => f.producto.codigo, ancho: 10 },
        { titulo: "Materia prima", valor: (f) => f.producto.nombre, ancho: 28 },
        { titulo: "Despachado", valor: (f) => f.producto.despachado, tipo: "numero", ancho: 12, total: true },
        { titulo: "Facturado", valor: (f) => f.producto.facturado, tipo: "numero", ancho: 12, total: true },
        { titulo: "Por facturar", valor: (f) => f.producto.porFacturar, tipo: "numero", ancho: 12, total: true },
        { titulo: "Facturado Q", valor: (f) => f.producto.montoFacturado, tipo: "dinero", ancho: 16, total: true },
        { titulo: "Por facturar Q", valor: (f) => f.producto.montoPorFacturar, tipo: "dinero", ancho: 16, total: true },
      ],
    },
  };
}
