import { UsuariosPanel } from "@/components/usuarios-panel";

export default function UsuariosPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Usuarios</h1>
        <p className="text-sm text-stone-600">
          Cuentas con acceso al sistema
        </p>
      </header>
      <UsuariosPanel />
    </main>
  );
}
