import { CobrosPanel } from "@/components/cobros-panel";

export default function CobrosPage() {
  return (
    <main className="w-full max-w-7xl flex-1 px-6 py-8 md:px-10">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Cobros a clientes</h1>
        <p className="text-sm text-stone-600">
          Lo que debe cada cliente por sus facturas y sus compras sin factura, y desde cuándo. Registra los pagos completos o los abonos; el saldo baja solo.
        </p>
      </header>
      <CobrosPanel />
    </main>
  );
}
