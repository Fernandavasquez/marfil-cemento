import { FacturacionPanel } from "@/components/facturacion-panel";

export default function FacturacionPage() {
  return (
    <main className="w-full max-w-7xl flex-1 px-6 py-8 md:px-10">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Facturas de compra</h1>
        <p className="text-sm text-stone-600">
          Pedidos ya liberados: anota la factura de Cementos Progreso de cada uno para saber cuáles faltan por facturar.
        </p>
      </header>
      <FacturacionPanel />
    </main>
  );
}
