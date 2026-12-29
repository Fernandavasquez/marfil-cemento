import { LiberarPedidosPanel } from "@/components/liberar-pedidos-panel";

export default function LiberarPedidosPage() {
  return (
    <main className="w-full max-w-7xl flex-1 px-6 py-8 md:px-10">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Liberar pedidos</h1>
        <p className="text-sm text-stone-600">
          Busca el pedido por su número y libéralo cuando el piloto ya lo recogió, anotando su nombre, la placa y el destino.
        </p>
      </header>
      <LiberarPedidosPanel />
    </main>
  );
}
