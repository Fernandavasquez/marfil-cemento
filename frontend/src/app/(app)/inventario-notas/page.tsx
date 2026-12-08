import { InventarioNotasPanel } from "@/components/inventario-notas-panel";

export default function InventarioNotasPage() {
  return (
    <main className="w-full max-w-7xl flex-1 px-6 py-8 md:px-10">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Inventario de notas</h1>
        <p className="text-sm text-stone-600">
          Todos los pedidos a Cementos Progreso, con filtros por estado y forma de pago.
        </p>
      </header>
      <InventarioNotasPanel />
    </main>
  );
}
