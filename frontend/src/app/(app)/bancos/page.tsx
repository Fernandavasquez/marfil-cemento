import { BancosPanel } from "@/components/bancos-panel";

export default function BancosPage() {
  return (
    <main className="w-full max-w-7xl flex-1 px-6 py-8 md:px-10">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Bancos</h1>
        <p className="text-sm text-stone-600">
          Los bancos con los que trabajas y la cantidad de dinero en cada uno. Al registrar una nota de entrada se descuenta su total del banco elegido; si se elimina un pedido pendiente, el dinero regresa.
        </p>
      </header>
      <BancosPanel />
    </main>
  );
}
