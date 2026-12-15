import { ClientesPanel } from "@/components/clientes-panel";

export default function ClientesPage() {
  return (
    <main className="w-full max-w-7xl flex-1 px-6 py-8 md:px-10">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Clientes</h1>
        <p className="text-sm text-stone-600">
          A quién se le despacha y se le factura. Un cliente nuevo viene como C/F (consumidor final); si tiene NIT, escríbelo.
        </p>
      </header>
      <ClientesPanel />
    </main>
  );
}
