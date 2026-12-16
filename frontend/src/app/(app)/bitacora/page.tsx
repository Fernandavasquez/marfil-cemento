import { BitacoraPanel } from "@/components/bitacora-panel";

export default function BitacoraPage() {
  return (
    <main className="w-full max-w-7xl flex-1 px-6 py-8 md:px-10">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Bitácora de cambios</h1>
        <p className="text-sm text-stone-600">
          Quién hizo cada cambio y cuándo: lo que se registró, editó, liberó, anuló o borró. Se anota solo y no se puede modificar.
        </p>
      </header>
      <BitacoraPanel />
    </main>
  );
}
