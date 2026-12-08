import { CategoriasPanel } from "@/components/categorias-panel";

export default function CategoriasPage() {
  return (
    <main className="w-full max-w-7xl flex-1 px-6 py-8 md:px-10">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Categorías</h1>
        <p className="text-sm text-stone-600">
          Agrupan la materia prima. Si cambias un nombre, se actualiza en toda la materia prima de esa categoría.
        </p>
      </header>
      <CategoriasPanel />
    </main>
  );
}
