/** Despachado contra facturado por cliente: cálculo puro, para poder probarlo. */

export interface FilaResumenBruta {
  clienteId: string;
  clienteNombre: string;
  clienteNit: string;
  productoId: string;
  productoCodigo: string;
  productoNombre: string;
  precioVenta: number;
  despachado: number;
  facturado: number;
  /** Lo facturado en quetzales (suma de subtotales de facturas vigentes). */
  montoFacturado: number;
}

export interface ProductoResumen {
  id: string;
  codigo: string;
  nombre: string;
  despachado: number;
  facturado: number;
  /** Despachado − facturado. Negativo: se facturó más de lo que salió. */
  porFacturar: number;
  montoFacturado: number;
  /** Lo que falta por facturar a precio de venta actual (0 si no falta o no tiene precio). */
  montoPorFacturar: number;
  sinPrecio: boolean;
}

export interface ClienteResumen {
  id: string;
  nombre: string;
  nit: string;
  productos: ProductoResumen[];
  montoFacturado: number;
  montoPorFacturar: number;
  /** Algún producto pendiente no tiene precio de venta: el monto por facturar se queda corto. */
  sinPrecio: boolean;
}

export interface ResumenFacturacion {
  clientes: ClienteResumen[];
  montoFacturado: number;
  montoPorFacturar: number;
}

const centavos = (n: number) => Math.round(n * 100);
const sumar = (montos: number[]) => montos.reduce((c, m) => c + centavos(m), 0) / 100;

export function armarResumen(filas: FilaResumenBruta[]): ResumenFacturacion {
  const porCliente = new Map<string, ClienteResumen>();
  for (const f of filas) {
    let c = porCliente.get(f.clienteId);
    if (!c) {
      c = { id: f.clienteId, nombre: f.clienteNombre, nit: f.clienteNit, productos: [], montoFacturado: 0, montoPorFacturar: 0, sinPrecio: false };
      porCliente.set(f.clienteId, c);
    }
    const porFacturar = f.despachado - f.facturado;
    const pendiente = Math.max(porFacturar, 0);
    c.productos.push({
      id: f.productoId,
      codigo: f.productoCodigo,
      nombre: f.productoNombre,
      despachado: f.despachado,
      facturado: f.facturado,
      porFacturar,
      montoFacturado: f.montoFacturado,
      montoPorFacturar: Math.round(pendiente * Math.round(f.precioVenta * 10_000) / 100) / 100,
      sinPrecio: pendiente > 0 && !(f.precioVenta > 0),
    });
  }
  const clientes = [...porCliente.values()].map((c) => {
    c.productos.sort((a, b) => a.codigo.localeCompare(b.codigo));
    c.montoFacturado = sumar(c.productos.map((p) => p.montoFacturado));
    c.montoPorFacturar = sumar(c.productos.map((p) => p.montoPorFacturar));
    c.sinPrecio = c.productos.some((p) => p.sinPrecio);
    return c;
  });
  // Primero a quien más se le debe facturar.
  clientes.sort((a, b) => b.montoPorFacturar - a.montoPorFacturar || a.nombre.localeCompare(b.nombre, 'es'));
  return {
    clientes,
    montoFacturado: sumar(clientes.map((c) => c.montoFacturado)),
    montoPorFacturar: sumar(clientes.map((c) => c.montoPorFacturar)),
  };
}
