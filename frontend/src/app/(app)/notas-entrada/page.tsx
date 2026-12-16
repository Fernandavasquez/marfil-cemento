import { NotasEntradaPanel } from "@/components/notas-entrada-panel";

export default function NotasEntradaPage() {
  return (
    <main className="w-full max-w-7xl flex-1 px-6 py-8 md:px-10">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Notas de entrada</h1>
        <p className="text-sm text-stone-600">
          Registra los pedidos hechos a Cementos Progreso. Quedan «por recoger» hasta que el piloto los trae y se liberan.
        </p>
      </header>
      <NotasEntradaPanel />
    </main>
  );
}
