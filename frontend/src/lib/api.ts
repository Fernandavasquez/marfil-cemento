export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";

export type RolUsuario = "admin" | "vendedor" | "secretaria" | "bodeguero" | "caja";

export const ROLES: RolUsuario[] = ["admin", "secretaria", "vendedor", "bodeguero", "caja"];

export interface Categoria {
  id: string;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
  /** Cuánta materia prima la usa. */
  totalProductos: number;
}

export interface DatosCategoria {
  nombre: string;
  descripcion?: string;
}

/** Unidad de medida de la materia prima. */
export interface Unidad {
  id: string;
  /** En singular: "Saco". */
  nombre: string;
  /** Para cantidades distintas de 1: "Sacos". */
  plural: string;
  activo: boolean;
  /** Cuánta materia prima la usa. */
  totalProductos: number;
}

export interface DatosUnidad {
  nombre: string;
  /** Si va vacío, el sistema lo arma: "Saco" → "Sacos". */
  plural?: string;
}

/** "1 saco", "5 sacos": el nombre de la unidad según la cantidad, en minúsculas. */
export const textoUnidad = (u: Pick<Unidad, "nombre" | "plural"> | null | undefined, cantidad = 1) =>
  u ? (cantidad === 1 ? u.nombre : u.plural).toLowerCase() : "";

export interface Producto {
  id: string;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  categoria: Pick<Categoria, "id" | "nombre" | "activo"> | null;
  unidad: Pick<Unidad, "id" | "nombre" | "plural" | "activo"> | null;
  precioCompra: number;
  precioVenta: number;
  stock: number;
  stockMinimo: number;
  activo: boolean;
  creadoEn: string;
  actualizadoEn: string;
}

/** Lo que se envía al crear o editar materia prima: el código y el stock los pone el sistema. */
export interface DatosProducto {
  nombre: string;
  categoriaId: string;
  unidadId: string;
  precioCompra: number;
  precioVenta: number;
  stockMinimo: number;
  descripcion?: string;
}


export interface Usuario {
  id: string;
  nombre: string;
  email: string;
  rol: RolUsuario;
  activo: boolean;
  creadoEn: string;
  actualizadoEn: string;
}

export interface NuevoUsuario {
  nombre: string;
  email: string;
  password: string;
  rol: RolUsuario;
}

export type EstadoNotaEntrada = "pendiente" | "liberado";
export type FormaPago = "abasto" | "nota_credito";

export const FORMAS_PAGO: { valor: FormaPago; texto: string }[] = [
  { valor: "abasto", texto: "Abasto" },
  { valor: "nota_credito", texto: "Nota de crédito" },
];

export const textoFormaPago = (valor: string) =>
  FORMAS_PAGO.find((f) => f.valor === valor)?.texto ?? valor;

export interface FiltroNotas {
  estado?: EstadoNotaEntrada;
  formaPago?: FormaPago;
  numeroPedido?: string;
  /** "si": solo facturados; "no": solo sin facturar. */
  facturado?: "si" | "no";
}

type UsuarioResumen = Pick<Usuario, "id" | "nombre" | "email" | "rol">;

export interface LineaNotaEntrada {
  id: string;
  orden: number;
  producto: Producto;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
}

export interface NotaEntrada {
  id: string;
  numeroPedido: string;
  proveedor: string;
  lineas: LineaNotaEntrada[];
  /** AAAA-MM-DD */
  fechaPedido: string;
  lugarEntrega: string;
  total: number;
  formaPago: FormaPago;
  banco: string;
  bancoId: string | null;
  cuenta: string | null;
  autorizacion: string;
  estado: EstadoNotaEntrada;
  registradoPor: UsuarioResumen | null;
  liberadoEn: string | null;
  liberadoPor: UsuarioResumen | null;
  /** Quién lo recogió; vacío si no se ha liberado o se liberó antes de pedir estos datos. */
  piloto: string | null;
  placa: string | null;
  destino: string | null;
  facturaNumero: string | null;
  facturaSap: string | null;
  /** AAAA-MM-DD */
  facturaFecha: string | null;
  facturaObservaciones: string | null;
  facturadoEn: string | null;
  facturadoPor: UsuarioResumen | null;
  /** Abasto: días para pagar desde la fecha de la factura. */
  diasGracia: number;
  /** Abasto: AAAA-MM-DD en que se pagó. */
  pagoFecha: string | null;
  pagoBanco: Pick<Banco, "id" | "nombre"> | null;
  pagoInteres: number | null;
  pagoReferencia: string | null;
  pagadoEn: string | null;
  pagadoPor: UsuarioResumen | null;
  creadoEn: string;
}

export interface NuevaLineaNotaEntrada {
  productoId: string;
  cantidad: number;
  precioUnitario: number;
}

export interface NuevaNotaEntrada {
  numeroPedido: string;
  lineas: NuevaLineaNotaEntrada[];
  /** AAAA-MM-DD; no puede ser futura. */
  fechaPedido: string;
  lugarEntrega: string;
  formaPago: FormaPago;
  /** Banco del que se paga. */
  bancoId: string;
  cuenta: string;
  autorizacion: string;
}

export interface DatosRecogida {
  piloto: string;
  placa: string;
  destino: string;
}

export interface DatosFactura {
  numeroFactura: string;
  numeroSap?: string;
  /** Solo abasto. */
  diasGracia?: number;
  /** AAAA-MM-DD */
  fechaFactura: string;
  observaciones?: string;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    credentials: "include", // envía la cookie de sesión
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const message = Array.isArray(body?.message)
      ? body.message.join(", ")
      : (body?.message ?? `Error ${res.status}`);

    // Sesión vencida o inválida: limpiar la cookie y volver al login.
    if (res.status === 401 && !path.startsWith("/auth/")) {
      await fetch(`${API_URL}/auth/logout`, {
        method: "POST",
        credentials: "include",
      }).catch(() => undefined);
      // Fuera de un componente no hay router: recarga completa hacia el login.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = "/login";
    }
    throw new ApiError(message, res.status);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export const authApi = {
  login: (email: string, password: string) =>
    request<{ usuario: Usuario }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  logout: () => request<void>("/auth/logout", { method: "POST" }),
  perfil: () => request<Usuario>("/auth/perfil"),
  cambiarPassword: (passwordActual: string, passwordNueva: string) =>
    request<void>("/auth/password", {
      method: "PATCH",
      body: JSON.stringify({ passwordActual, passwordNueva }),
    }),
};

export const productosApi = {
  listar: () => request<Producto[]>("/productos"),
  crear: (data: DatosProducto) =>
    request<Producto>("/productos", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  guardarMinimos: (minimos: { productoId: string; stockMinimo: number }[]) =>
    request<Producto[]>("/productos/minimos", { method: "PATCH", body: JSON.stringify({ minimos }) }),
  actualizar: (id: string, data: Partial<DatosProducto> & { activo?: boolean }) =>
    request<Producto>(`/productos/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
};

/** Un cambio hecho en el sistema. */
export interface RegistroBitacora {
  id: string;
  fecha: string;
  usuarioId: string | null;
  usuarioNombre: string;
  rol: string;
  modulo: string;
  accion: string;
  referencia: string;
  detalle: string;
  entidadId: string | null;
  metodo: string;
  ruta: string;
}

export interface EstadoMes {
  mes: string;
  terminado: boolean;
  cierre: { mes: string; cerradoEn: string; cerradoPor: Pick<Usuario, "id" | "nombre">; nota: string | null } | null;
  salidas: number;
  facturas: number;
  cobros: number;
  ajustes: number;
}

export const cierresApi = {
  estado: () => request<EstadoMes[]>("/cierres"),
  cerrar: (mes: string, nota?: string) => request<unknown>("/cierres", { method: "POST", body: JSON.stringify({ mes, nota }) }),
  reabrir: (mes: string) => request<unknown>(`/cierres/${mes}`, { method: "DELETE" }),
};

export const bitacoraApi = {
  listar: (filtro: FiltroFechas & { usuarioId?: string; modulo?: string; buscar?: string } = {}) =>
    request<RegistroBitacora[]>(`/bitacora${consulta(filtro)}`),
};

export const usuariosApi = {
  listar: () => request<Usuario[]>("/usuarios"),
  crear: (data: NuevoUsuario) =>
    request<Usuario>("/usuarios", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  actualizar: (id: string, data: Partial<NuevoUsuario> & { activo?: boolean }) =>
    request<Usuario>(`/usuarios/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  eliminar: (id: string) => request<void>(`/usuarios/${id}`, { method: "DELETE" }),
};

export const notasEntradaApi = {
  listar: (filtro: FiltroNotas = {}) => {
    const params = new URLSearchParams(
      Object.entries(filtro).filter(([, v]) => v) as [string, string][],
    ).toString();
    return request<NotaEntrada[]>(`/notas-entrada${params ? `?${params}` : ""}`);
  },
  crear: (data: NuevaNotaEntrada) =>
    request<NotaEntrada>("/notas-entrada", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  liberar: (id: string, data: DatosRecogida) =>
    request<NotaEntrada>(`/notas-entrada/${id}/liberar`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
  facturar: (id: string, data: DatosFactura) =>
    request<NotaEntrada>(`/notas-entrada/${id}/facturar`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
  pagar: (id: string, data: { fecha: string; bancoId: string; interes?: number; referencia?: string }) =>
    request<NotaEntrada>(`/notas-entrada/${id}/pago`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
  anularPago: (id: string, motivo: string) =>
    request<NotaEntrada>(`/notas-entrada/${id}/pago/anular`, {
      method: "POST",
      body: JSON.stringify({ motivo }),
    }),
  cambiarDiasGracia: (id: string, diasGracia: number) =>
    request<NotaEntrada>(`/notas-entrada/${id}/dias-gracia`, {
      method: "PATCH",
      body: JSON.stringify({ diasGracia }),
    }),
  deshacerFactura: (id: string) =>
    request<NotaEntrada>(`/notas-entrada/${id}/factura`, { method: "DELETE" }),
  eliminar: (id: string) =>
    request<void>(`/notas-entrada/${id}`, { method: "DELETE" }),
};

export const categoriasApi = {
  listar: () => request<Categoria[]>("/categorias"),
  crear: (data: DatosCategoria) =>
    request<Categoria>("/categorias", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  actualizar: (id: string, data: Partial<DatosCategoria> & { activo?: boolean }) =>
    request<Categoria>(`/categorias/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  eliminar: (id: string) =>
    request<void>(`/categorias/${id}`, { method: "DELETE" }),
};

export const unidadesApi = {
  listar: () => request<Unidad[]>("/unidades"),
  crear: (data: DatosUnidad) =>
    request<Unidad>("/unidades", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  actualizar: (id: string, data: Partial<DatosUnidad> & { activo?: boolean }) =>
    request<Unidad>(`/unidades/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  eliminar: (id: string) => request<void>(`/unidades/${id}`, { method: "DELETE" }),
};

export interface Banco {
  id: string;
  nombre: string;
  /** Número de cuenta; se propone al registrar un pedido con este banco. */
  cuenta: string;
  activo: boolean;
  /** Dinero en la cuenta. Null mientras no se ha anotado. */
  saldo: number | null;
}

/** Lo que se anota a mano; "saldo" pone la cuenta exactamente en ese monto. */
export type TipoMovimientoManual = "saldo" | "deposito" | "retiro";

/** Un cambio del saldo de una cuenta: lo anotado a mano, un pedido pagado o un cobro que entró. */
export interface MovimientoBanco {
  id: string;
  tipo: TipoMovimientoManual | "pedido" | "cobro";
  /** AAAA-MM-DD */
  fecha: string;
  creadoEn: string;
  monto: number;
  /** Número de pedido, factura o salida. */
  documento: string | null;
  detalle: string | null;
  /** Número de boleta, cheque o transferencia. */
  referencia: string | null;
  /** La parte del monto que es interés (abasto). */
  interes: number | null;
  usuario: string | null;
  anulado: boolean;
  motivoAnulacion: string | null;
  /** Lo que subió (+) o bajó (−) el saldo. */
  cambio: number | null;
  /** Saldo después del movimiento. */
  saldo: number | null;
}

export interface HistorialBanco {
  banco: Banco;
  saldoAnterior: number | null;
  saldoFinal: number | null;
  /** Del más antiguo al más reciente. */
  movimientos: MovimientoBanco[];
}

export const textoMovimientoBanco = (m: MovimientoBanco) =>
  m.tipo === "pedido"
    ? `Pago del pedido ${m.documento}`
    : m.tipo === "cobro"
      ? `Cobro de ${m.documento}`
      : { saldo: "Saldo anotado", deposito: "Depósito", retiro: "Retiro" }[m.tipo];

export interface DatosBanco {
  nombre: string;
  cuenta: string;
}

export const bancosApi = {
  listar: () => request<Banco[]>("/bancos"),
  crear: (data: DatosBanco) =>
    request<Banco>("/bancos", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  actualizar: (id: string, data: Partial<DatosBanco> & { activo?: boolean }) =>
    request<Banco>(`/bancos/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  eliminar: (id: string) => request<void>(`/bancos/${id}`, { method: "DELETE" }),
  historial: (id: string, filtro: { desde?: string; hasta?: string }) => {
    const params = new URLSearchParams(Object.entries(filtro).filter(([, v]) => v) as [string, string][]).toString();
    return request<HistorialBanco>(`/bancos/${id}/movimientos${params ? `?${params}` : ""}`);
  },
  registrarMovimiento: (id: string, data: { tipo: TipoMovimientoManual; fecha: string; monto: number; concepto?: string; documento?: string }) =>
    request<{ id: string }>(`/bancos/${id}/movimientos`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
  anularMovimiento: (id: string, movimientoId: string, motivo: string) =>
    request<{ id: string }>(`/bancos/${id}/movimientos/${movimientoId}/anular`, {
      method: "POST",
      body: JSON.stringify({ motivo }),
    }),
};

export interface Cliente {
  id: string;
  nombre: string;
  /** Sin guion (1234567K), CUI de 13 dígitos o C/F. */
  nit: string;
  telefono: string | null;
  direccion: string | null;
  activo: boolean;
}

export interface DatosCliente {
  nombre: string;
  nit: string;
  telefono?: string;
  direccion?: string;
}

export const clientesApi = {
  listar: () => request<Cliente[]>("/clientes"),
  crear: (data: DatosCliente) =>
    request<Cliente>("/clientes", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  actualizar: (id: string, data: Partial<DatosCliente> & { activo?: boolean }) =>
    request<Cliente>(`/clientes/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  eliminar: (id: string) => request<void>(`/clientes/${id}`, { method: "DELETE" }),
};

export interface LineaSalida {
  id: string;
  orden: number;
  producto: Producto;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
  /** Unidades ya facturadas en facturas vigentes. */
  facturado: number;
}

export type EstadoSalida = "vigente" | "anulada";

/** Cómo paga el cliente; crédito: se lo lleva sin pagar nada. */
export type FormaPagoSalida = "efectivo" | "cheque" | "deposito" | "transferencia" | "credito";

export interface Salida {
  id: string;
  /** Correlativo; se muestra como S-000001. */
  numero: number;
  /** AAAA-MM-DD */
  fecha: string;
  cliente: Cliente;
  lineas: LineaSalida[];
  observaciones: string | null;
  registradoPor: Pick<Usuario, "id" | "nombre">;
  creadoEn: string;
  estado: EstadoSalida;
  motivoAnulacion: string | null;
  anuladaEn: string | null;
  anuladaPor: Pick<Usuario, "id" | "nombre"> | null;
  total: number;
  /** Se registró sin precio: el total usa el precio de venta actual. */
  precioEstimado: boolean;
  /** false: el cliente no quiso factura; se cobra la salida directamente. */
  conFactura: boolean;
  /** null en las salidas registradas antes de pedirla. */
  formaPago: FormaPagoSalida | null;
  /** Pagado al salir el material (y después, si es sin factura). */
  pagado: number;
  /** De lo pagado, lo que todavía no pasa a una factura. */
  anticipo: number;
  /** Facturas vigentes que la cobran, completa o por partes. */
  facturas: { id: string; serie: string; numero: string }[];
}

export interface NuevaSalida {
  fecha: string;
  clienteId: string;
  lineas: { productoId: string; cantidad: number; precioUnitario: number }[];
  conFactura: boolean;
  formaPago: FormaPagoSalida;
  /** Lo que paga ahora: todo o una parte. */
  pago?: { monto: number; bancoId?: string; referencia?: string };
  observaciones?: string;
}

/** si: facturadas completas; no: les falta algo por facturar; no-quiere: el cliente no quiso factura. */
export type FiltroFacturada = "si" | "no" | "no-quiere";

export interface FiltroFechas {
  desde?: string;
  hasta?: string;
}

const consulta = (filtro: object) => {
  const params = new URLSearchParams(
    Object.entries(filtro).filter(([, v]) => v) as [string, string][],
  ).toString();
  return params ? `?${params}` : "";
};

export const salidasApi = {
  listar: (filtro: FiltroFechas & { clienteId?: string; facturada?: FiltroFacturada; estado?: EstadoSalida } = {}) =>
    request<Salida[]>(`/salidas${consulta(filtro)}`),
  crear: (data: NuevaSalida) =>
    request<Salida>("/salidas", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  cambiarFactura: (id: string, conFactura: boolean) =>
    request<Salida>(`/salidas/${id}/factura`, { method: "PATCH", body: JSON.stringify({ conFactura }) }),
  anular: (id: string, motivo: string) =>
    request<Salida>(`/salidas/${id}/anular`, {
      method: "POST",
      body: JSON.stringify({ motivo }),
    }),
};

export type TipoMovimiento = "ajuste" | "compra" | "salida";

export const TIPOS_MOVIMIENTO: { valor: TipoMovimiento; texto: string }[] = [
  { valor: "compra", texto: "Compra (pedido liberado)" },
  { valor: "salida", texto: "Salida de bodega" },
  { valor: "ajuste", texto: "Ajuste (conteo)" },
];

/** Una salida con cantidad positiva es la devolución que quedó al anularla. */
export const esAnulacion = (m: Pick<MovimientoInventario, "tipo" | "cantidad">) => m.tipo === "salida" && m.cantidad > 0;

export const textoMovimiento = (m: Pick<MovimientoInventario, "tipo" | "cantidad">) =>
  esAnulacion(m) ? "Anulación de salida" : (TIPOS_MOVIMIENTO.find((t) => t.valor === m.tipo)?.texto ?? m.tipo);

export interface MovimientoInventario {
  id: string;
  fecha: string;
  producto: Producto;
  tipo: TipoMovimiento;
  /** Positiva si entra, negativa si sale. */
  cantidad: number;
  stockResultante: number;
  nota: Pick<NotaEntrada, "id" | "numeroPedido"> | null;
  salida: (Pick<Salida, "id" | "numero"> & { cliente: Pick<Cliente, "nombre"> }) | null;
  motivo: string | null;
  usuario: Pick<Usuario, "id" | "nombre"> | null;
  creadoEn: string;
}

export const inventarioApi = {
  movimientos: (filtro: FiltroFechas & { productoId?: string; tipo?: TipoMovimiento; notaId?: string; salidaId?: string } = {}) =>
    request<MovimientoInventario[]>(`/inventario/movimientos${consulta(filtro)}`),
  /** Cuánto había en esa fecha (el día 1, al empezar) y cuánto hay hoy. */
  existenciaEn: (productoId: string, fecha: string) =>
    request<{ existencia: number; hoy: number }>(`/inventario/existencia?${new URLSearchParams({ productoId, fecha })}`),
  ajustar: (data: { productoId: string; existencia: number; fecha?: string; motivo?: string }) =>
    request<MovimientoInventario>("/inventario/ajustes", {
      method: "POST",
      body: JSON.stringify(data),
    }),
};

export type EstadoFactura = "vigente" | "anulada";

export interface LineaFactura {
  id: string;
  orden: number;
  producto: Producto;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
}

export interface Factura {
  id: string;
  serie: string;
  numero: string;
  /** AAAA-MM-DD */
  fecha: string;
  /** Quien compró. */
  cliente: Cliente;
  /** Otro nombre y NIT que lleva la factura, si lo pidió quien compró; null: los del cliente. */
  aNombreDe: string | null;
  aNombreNit: string | null;
  lineas: LineaFactura[];
  total: number;
  observaciones: string | null;
  estado: EstadoFactura;
  motivoAnulacion: string | null;
  anuladaEn: string | null;
  anuladaPor: Pick<Usuario, "id" | "nombre"> | null;
  registradoPor: Pick<Usuario, "id" | "nombre">;
  creadoEn: string;
  /** Suma de los cobros vigentes. */
  pagado: number;
  /** Lo que falta pagar (0 si está anulada). */
  saldo: number;
  /** Salidas de bodega que cobra. */
  salidas?: { id: string; numero: number; fecha: string }[];
}

export interface NuevaFactura {
  serie?: string;
  numero: string;
  fecha: string;
  clienteId: string;
  lineas: { productoId: string; cantidad: number; precioUnitario: number }[];
  observaciones?: string;
  aNombreDe?: string;
  aNombreNit?: string;
  /** Salidas de bodega que cobra (del mismo cliente y con algo por facturar). */
  salidaIds?: string[];
}

export type FormaCobro = "efectivo" | "deposito" | "transferencia" | "cheque";
export type EstadoCobro = "vigente" | "anulado";

/** Pago o abono de un cliente a una factura o a una salida (una de las dos viene en null). Si la salida es con factura, es un anticipo. */
export interface Cobro {
  id: string;
  factura: (Pick<Factura, "id" | "serie" | "numero" | "fecha" | "total" | "estado"> & { cliente: Cliente }) | null;
  salida: (Pick<Salida, "id" | "numero" | "fecha" | "estado" | "conFactura"> & { cliente: Cliente }) | null;
  /** AAAA-MM-DD */
  fecha: string;
  monto: number;
  forma: FormaCobro;
  banco: Banco | null;
  referencia: string | null;
  observaciones: string | null;
  estado: EstadoCobro;
  motivoAnulacion: string | null;
  anuladoEn: string | null;
  anuladoPor: Pick<Usuario, "id" | "nombre"> | null;
  registradoPor: Pick<Usuario, "id" | "nombre">;
  creadoEn: string;
}

export interface NuevoCobro {
  /** Se envía facturaId o salidaId, no las dos. */
  facturaId?: string;
  salidaId?: string;
  fecha: string;
  monto: number;
  forma: FormaCobro;
  bancoId?: string;
  referencia?: string;
  observaciones?: string;
}

/** Tramos de antigüedad, en días desde la fecha de la factura. */
export type Tramo = "0-30" | "31-60" | "61-90" | "mas-90";

/** Lo que se cobra: una factura, o una salida que el cliente pidió sin factura. */
export type TipoDocumento = "factura" | "salida";

/** Factura o salida sin factura con saldo. En una salida, serie y número forman "S-000001". */
export interface FacturaPorCobrar {
  id: string;
  tipo: TipoDocumento;
  serie: string;
  numero: string;
  fecha: string;
  total: number;
  pagado: number;
  saldo: number;
  dias: number;
  tramo: Tramo;
}

export interface CuentaCliente {
  cliente: { id: string; nombre: string; nit: string | null };
  saldo: number;
  tramos: Record<Tramo, number>;
  facturas: FacturaPorCobrar[];
}

export interface CuentasPorCobrar {
  corte: string;
  saldo: number;
  tramos: Record<Tramo, number>;
  clientes: CuentaCliente[];
}

export interface MovimientoCuenta {
  fecha: string;
  tipo: TipoDocumento | "cobro";
  documento: string;
  detalle: string;
  cargo: number;
  abono: number;
  saldo: number;
}

/** Estado de cuenta de un cliente en un periodo. */
export interface EstadoCuenta {
  cliente: { id: string; nombre: string; nit: string; direccion: string | null; telefono: string | null };
  desde: string;
  hasta: string;
  saldoAnterior: number;
  movimientos: MovimientoCuenta[];
  cargos: number;
  abonos: number;
  saldoFinal: number;
  pendientes: CuentaCliente | null;
  despacho: ClienteResumen | null;
}

export const cobrosApi = {
  listar: (filtro: FiltroFechas & { clienteId?: string; facturaId?: string; estado?: EstadoCobro } = {}) =>
    request<Cobro[]>(`/cobros${consulta(filtro)}`),
  crear: (data: NuevoCobro) => request<Cobro>("/cobros", { method: "POST", body: JSON.stringify(data) }),
  anular: (id: string, motivo: string) =>
    request<Cobro>(`/cobros/${id}/anular`, { method: "POST", body: JSON.stringify({ motivo }) }),
  estadoCuenta: (filtro: { clienteId: string; desde: string; hasta: string }) =>
    request<EstadoCuenta>(`/cobros/estado-cuenta${consulta(filtro)}`),
  cuentas: (filtro: { corte?: string; clienteId?: string } = {}) =>
    request<CuentasPorCobrar>(`/cobros/cuentas-por-cobrar${consulta(filtro)}`),
};

export interface VentaMes {
  mes: string;
  facturado: number;
  /** Salidas que el cliente pidió sin factura, en Q. */
  sinFactura: number;
  cobrado: number;
  facturas: number;
}

export interface TopVenta {
  id: string;
  nombre: string;
  monto: number;
  cantidad: number;
}

/** Ventas de los últimos 12 meses y lo más vendido, para el inicio. */
export interface Estadisticas {
  desde: string;
  hasta: string;
  meses: VentaMes[];
  materiaPrima: TopVenta[];
  clientes: TopVenta[];
}

export const facturasApi = {
  estadisticas: () => request<Estadisticas>("/facturas/estadisticas"),
  listar: (filtro: FiltroFechas & { clienteId?: string; estado?: EstadoFactura } = {}) =>
    request<Factura[]>(`/facturas${consulta(filtro)}`),
  crear: (data: NuevaFactura) =>
    request<Factura>("/facturas", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  anular: (id: string, motivo: string) =>
    request<Factura>(`/facturas/${id}/anular`, {
      method: "POST",
      body: JSON.stringify({ motivo }),
    }),
};

export interface FilaControl {
  inicial: number;
  compras: number;
  total: number;
  ventas: number;
  ajustes: number;
  final: number;
  facturado: number;
  sinFactura: number;
  porSacar: number;
  restanteAnterior: number;
  pendiente: number;
}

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

/** De dónde salió el costo: compras del mes, compras anteriores, precio de la ficha o ninguno. */
export type FuenteCosto = "compras-mes" | "compras-anteriores" | "precio-compra" | "sin-costo";

export interface ControlMensual {
  /** AAAA-MM */
  mes: string;
  desde: string;
  hasta: string;
  categorias: { id: string | null; nombre: string; productos: ProductoControl[] }[];
  /** Totales de la valorización, en Q. */
  valorFinal: number;
  valorPendiente: number;
  /** Números que no pueden ser y hay que revisar. */
  avisos: string[];
  /** Si el mes está cerrado, cuándo se guardaron estos números. */
  cerradoEn: string | null;
}

export interface PendienteInicial {
  productoId: string;
  /** AAAA-MM */
  mes: string;
  cantidad: number;
}

export const controlMensualApi = {
  ver: (mes: string) => request<ControlMensual>(`/control-mensual?mes=${encodeURIComponent(mes)}`),
  pendientes: () => request<PendienteInicial[]>("/control-mensual/pendientes-iniciales"),
  guardarPendientes: (mes: string, valores: { productoId: string; cantidad: number | null }[]) =>
    request<PendienteInicial[]>("/control-mensual/pendientes-iniciales", {
      method: "PUT",
      body: JSON.stringify({ mes, valores }),
    }),
};

export interface ProductoResumen {
  id: string;
  codigo: string;
  nombre: string;
  despachado: number;
  facturado: number;
  /** Despachado − facturado. Negativo: se facturó más de lo que salió. */
  porFacturar: number;
  montoFacturado: number;
  /** Lo que falta por facturar, a precio de venta actual. */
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
  sinPrecio: boolean;
}

export interface ResumenFacturacion {
  clientes: ClienteResumen[];
  montoFacturado: number;
  montoPorFacturar: number;
}

export const resumenFacturacionApi = {
  ver: (filtro: FiltroFechas & { clienteId?: string } = {}) =>
    request<ResumenFacturacion>(`/facturas/resumen-clientes${consulta(filtro)}`),
};
