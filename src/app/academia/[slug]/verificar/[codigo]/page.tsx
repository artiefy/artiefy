import { Suspense } from 'react';

import Link from 'next/link';
import { notFound } from 'next/navigation';

import { BadgeCheck, CircleX } from 'lucide-react';

import { academiaPorSlug } from '~/server/academy/academias';
import { verificarConstancia } from '~/server/academy/aula';

import type { Route } from 'next';

// <slug>.artiefy.com/verificar/<código> — página pública que valida una
// constancia de la academia (3.9): nombre, curso, horas y fecha. Nunca
// muestra datos de pagos.

type Props = { params: Promise<{ slug: string; codigo: string }> };

export default function VerificarCodigoPage({ params }: Props) {
  return (
    <Suspense>
      <Resultado params={params} />
    </Suspense>
  );
}

async function Resultado({ params }: Props) {
  const { slug, codigo } = await params;
  const academia = await academiaPorSlug(slug);
  if (!academia) notFound();
  const datos = await verificarConstancia(
    academia.id,
    decodeURIComponent(codigo)
  );
  const fecha = datos
    ? new Date(datos.fecha).toLocaleDateString('es-CO', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : '';

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-4 py-16">
      <div className="rounded-2xl border border-current/15 p-8 text-center">
        <p className="text-sm font-semibold opacity-70">{academia.nombre}</p>
        {datos ? (
          <>
            <BadgeCheck className="mx-auto mt-4 size-12 text-emerald-500" />
            <h1 className="mt-3 text-2xl font-bold">Constancia válida</h1>
            <dl className="mt-6 space-y-2 text-left text-sm">
              {[
                ['Nombre', datos.nombre],
                ['Curso', datos.curso],
                [
                  'Intensidad',
                  datos.horas != null ? `${datos.horas} horas` : '—',
                ],
                ['Fecha de finalización', fecha],
                ['Código', decodeURIComponent(codigo).toUpperCase()],
              ].map(([k, v]) => (
                <div
                  key={k}
                  className="flex justify-between gap-4 border-b border-current/10 pb-2"
                >
                  <dt className="opacity-60">{k}</dt>
                  <dd className="text-right font-medium">{v}</dd>
                </div>
              ))}
            </dl>
          </>
        ) : (
          <>
            <CircleX className="mx-auto mt-4 size-12 text-red-500" />
            <h1 className="mt-3 text-2xl font-bold">Código no válido</h1>
            <p className="mt-2 text-sm opacity-70">
              No encontramos una constancia de {academia.nombre} con ese código.
              Revisa que esté escrito igual que en el documento.
            </p>
          </>
        )}
        <Link
          href={'/verificar' as Route}
          className="mt-6 inline-block text-sm font-semibold text-[var(--ac-primario)] hover:underline"
        >
          Verificar otro código
        </Link>
      </div>
    </main>
  );
}
