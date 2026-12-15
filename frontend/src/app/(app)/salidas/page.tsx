import { SalidasPanel } from "@/components/salidas-panel";

export default function SalidasPage() {
  return (
    <main className="w-full max-w-7xl flex-1 px-6 py-8 md:px-10">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Salidas de bodega</h1>
        <p className="text-sm text-stone-600">
          Material que sale de bodega hacia un cliente. Al registrarla se descuenta de la existencia; no deja sacar más de lo que hay en el sistema.
        </p>
      </header>
      <SalidasPanel />
    </main>
  );
}
