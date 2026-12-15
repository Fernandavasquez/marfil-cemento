import { BancosPanel } from "@/components/bancos-panel";

export default function BancosPage() {
  return (
    <main className="w-full max-w-7xl flex-1 px-6 py-8 md:px-10">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Bancos</h1>
        <p className="text-sm text-stone-600">
          Los bancos con los que se pagan los pedidos y su número de cuenta. Al registrar una nota de entrada, al elegir el banco se propone su cuenta.
        </p>
      </header>
      <BancosPanel />
    </main>
  );
}
