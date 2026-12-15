import { FacturasClientesPanel } from "@/components/facturas-clientes-panel";

export default function FacturasClientesPage() {
  return (
    <main className="w-full max-w-7xl flex-1 px-6 py-8 md:px-10">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Facturas a clientes</h1>
        <p className="text-sm text-stone-600">
          Las facturas que El Marfil emite a sus clientes. No mueven la existencia (eso lo hacen las salidas de bodega); sirven para cuadrar lo despachado contra lo facturado.
        </p>
      </header>
      <FacturasClientesPanel />
    </main>
  );
}
