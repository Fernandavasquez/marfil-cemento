export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";

export type UnidadMedida = "saco" | "unidad" | "m3" | "kg" | "tonelada";
export type RolUsuario = "admin" | "vendedor";

export interface Producto {
  id: string;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  categoria: string | null;
  unidad: UnidadMedida;
  precioCompra: number;
  precioVenta: number;
  stock: number;
  stockMinimo: number;
  activo: boolean;
  creadoEn: string;
  actualizadoEn: string;
}

export type NuevoProducto = Pick<
  Producto,
  "codigo" | "nombre" | "unidad" | "precioCompra" | "precioVenta" | "stock"
> &
  Partial<Pick<Producto, "categoria" | "stockMinimo">>;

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
  crear: (data: NuevoProducto) =>
    request<Producto>("/productos", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  eliminar: (id: string) =>
    request<void>(`/productos/${id}`, { method: "DELETE" }),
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
};
