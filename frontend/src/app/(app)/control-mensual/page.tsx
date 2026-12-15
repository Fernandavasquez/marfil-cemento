import { ControlMensualPanel } from "@/components/control-mensual-panel";

export default function ControlMensualPage() {
  return (
    <main className="w-full max-w-7xl flex-1 px-6 py-8 md:px-10">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Control mensual de inventario</h1>
        <p className="text-sm text-stone-600">
          La hoja de control de cada mes por categoría: inventario, compras, ventas reales, lo facturado y lo pendiente de facturar. Se calcula sola con los pedidos liberados, las salidas de bodega y las facturas a clientes.
        </p>
      </header>
      <ControlMensualPanel />
    </main>
  );
}
