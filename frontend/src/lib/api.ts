export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";

export type UnidadMedida = "saco" | "unidad" | "m3" | "kg" | "tonelada";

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

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const message = Array.isArray(body?.message)
      ? body.message.join(", ")
      : (body?.message ?? `Error ${res.status}`);
    throw new Error(message);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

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
