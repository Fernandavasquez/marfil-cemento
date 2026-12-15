import { MovimientosPanel } from "@/components/movimientos-panel";

export default function MovimientosPage() {
  return (
    <main className="w-full max-w-7xl flex-1 px-6 py-8 md:px-10">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Movimientos de inventario</h1>
        <p className="text-sm text-stone-600">
          Todo lo que entra y sale de bodega: pedidos liberados, salidas a clientes y ajustes por conteo, con la existencia que queda después de cada uno.
        </p>
      </header>
      <MovimientosPanel />
    </main>
  );
}
