import { MateriaPrimaPanel } from "@/components/materia-prima-panel";

export default function MateriaPrimaPage() {
  return (
    <main className="w-full max-w-7xl flex-1 px-6 py-8 md:px-10">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Materia prima</h1>
        <p className="text-sm text-stone-600">
          Catálogo de lo que se compra y se vende. El stock empieza en 0 y lo moverán las entradas y salidas.
        </p>
      </header>
      <MateriaPrimaPanel />
    </main>
  );
}
