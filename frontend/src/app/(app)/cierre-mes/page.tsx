import { CierreMesPanel } from "@/components/cierre-mes-panel";

export default function CierreMesPage() {
  return (
    <main className="w-full max-w-5xl flex-1 px-6 py-8 md:px-10">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Cierre de mes</h1>
        <p className="text-sm text-stone-600">
          Al cerrar un mes ya nadie puede registrar ni anular salidas, facturas, cobros o ajustes con fecha en ese mes, ni cambiar sus restantes iniciales: los números que entregaste se quedan quietos. Si hay que corregir algo, reábrelo; queda anotado en la bitácora.
        </p>
      </header>
      <CierreMesPanel />
    </main>
  );
}
