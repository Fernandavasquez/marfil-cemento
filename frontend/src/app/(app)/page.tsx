import { ProductosPanel } from "@/components/productos-panel";

export default function ProductosPage() {
  return (
    <main className="w-full max-w-7xl flex-1 px-6 py-8 md:px-10">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Productos</h1>
        <p className="text-sm text-stone-600">
          Compra, venta e inventario de productos de construcción
        </p>
      </header>
      <ProductosPanel />
    </main>
  );
}
