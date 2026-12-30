import { PagosAbastoPanel } from "@/components/pagos-abasto-panel";

export default function PagosAbastoPage() {
  return (
    <main className="w-full max-w-7xl flex-1 px-6 py-8 md:px-10">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Pagos de abasto</h1>
        <p className="text-sm text-stone-600">
          Lo que se debe a Cementos Progreso por abasto y cuándo vence. El dinero sale del banco hasta que registras el pago.
        </p>
      </header>
      <PagosAbastoPanel />
    </main>
  );
}
