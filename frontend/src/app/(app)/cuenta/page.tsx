import { MiCuenta } from "@/components/mi-cuenta";

export default function CuentaPage() {
  return (
    <main className="w-full max-w-7xl flex-1 px-6 py-8 md:px-10">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Mi cuenta</h1>
        <p className="text-sm text-stone-600">Tus datos y la contraseña con la que ingresas</p>
      </header>
      <MiCuenta />
    </main>
  );
}
