import { UnidadesPanel } from "@/components/unidades-panel";

export default function UnidadesPage() {
  return (
    <main className="w-full max-w-7xl flex-1 px-6 py-8 md:px-10">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Unidades de medida</h1>
        <p className="text-sm text-stone-600">
          Cómo se cuenta cada materia prima (saco, unidad, metro cúbico…). Si cambias un nombre, se actualiza en toda la materia prima que la usa.
        </p>
      </header>
      <UnidadesPanel />
    </main>
  );
}
