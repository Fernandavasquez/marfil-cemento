import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/login-form";
import { LogoEmpresa } from "@/components/logo-empresa";
import { EMPRESA } from "@/lib/empresa";

export const metadata: Metadata = { title: `Iniciar sesión · ${EMPRESA}` };

async function Formulario({ searchParams }: PageProps<"/login">) {
  const { desde } = await searchParams;
  return <LoginForm desde={typeof desde === "string" ? desde : undefined} />;
}

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <main className="flex flex-1 items-center justify-center px-6 py-16">
      <div className="w-full max-w-sm rounded-xl border border-stone-200 bg-white p-8 shadow-sm">
        <LogoEmpresa className="mx-auto mb-5 max-h-40 w-auto" />
        <h1 className="text-2xl font-semibold tracking-tight">{EMPRESA}</h1>
        <p className="mb-6 text-sm text-stone-600">Ingresa con tu cuenta</p>
        <Suspense>
          <Formulario {...props} />
        </Suspense>
      </div>
    </main>
  );
}
