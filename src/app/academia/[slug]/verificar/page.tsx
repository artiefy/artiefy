import { redirect } from 'next/navigation';

import type { Route } from 'next';

// <slug>.artiefy.com/verificar?codigo=… — formulario público para verificar
// una constancia de la academia (3.9).

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ codigo?: string }>;
};

export default async function VerificarPage({ searchParams }: Props) {
  const codigo = (await searchParams).codigo?.trim();
  if (codigo) {
    redirect(`/verificar/${encodeURIComponent(codigo.toUpperCase())}` as Route);
  }
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-16 text-center">
      <h1 className="text-2xl font-bold">Verificar constancia</h1>
      <p className="mt-2 text-sm opacity-70">
        Escribe el código de verificación que aparece en la constancia.
      </p>
      <form method="get" className="mt-6 flex gap-2">
        <input
          name="codigo"
          required
          placeholder="Ej.: 1K-2F-A1B2C3D4E5"
          className="h-11 flex-1 rounded-lg border border-current/20 bg-transparent px-3 font-mono uppercase"
        />
        <button
          type="submit"
          className="h-11 rounded-lg bg-[var(--ac-primario)] px-4 font-semibold text-[var(--ac-primario-texto)]"
        >
          Verificar
        </button>
      </form>
    </main>
  );
}
