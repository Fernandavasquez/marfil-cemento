import { CambiarPasswordForm } from "@/components/cambiar-password-form";

export default function CuentaPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Mi cuenta</h1>
        <p className="text-sm text-stone-600">Cambia la contraseña con la que ingresas</p>
      </header>
      <section className="max-w-md rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
        <CambiarPasswordForm />
      </section>
    </main>
  );
}
