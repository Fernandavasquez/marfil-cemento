import { BancosPanel } from "@/components/bancos-panel";

export default function BancosPage() {
  return (
    <main className="w-full max-w-7xl flex-1 px-6 py-8 md:px-10">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Bancos</h1>
        <p className="text-sm text-stone-600">
          Tus cuentas, cuánto hay en cada una y qué ha cambiado su saldo: pedidos pagados, cobros por depósito o transferencia y lo que anotes.
        </p>
      </header>
      <BancosPanel />
    </main>
  );
}
