'use client';

import { useState } from 'react';

import { useRouter } from 'next/navigation';

import { toast } from 'sonner';

// Aviso para aceptar la versión vigente de la política de datos (7.2).

export function AvisoPoliticaDatos({
  slug,
  version,
}: {
  slug: string;
  version: string;
}) {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);

  const aceptar = async () => {
    setEnviando(true);
    try {
      const res = await fetch(`/api/academia/${slug}/aula/autorizacion`, {
        method: 'POST',
      });
      if (!res.ok) throw new Error('No se pudo registrar la aceptación');
      toast.success('Gracias, quedó registrada tu autorización.');
      router.refresh();
    } catch (e) {
      toast.error((e as Error).message);
      setEnviando(false);
    }
  };

  return (
    <div className="border-b border-sky-500/30 bg-sky-500/15 px-4 py-2 text-center text-sm text-sky-700 dark:text-sky-300">
      Actualizamos nuestra{' '}
      <a
        href="/politica-de-datos"
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold underline"
      >
        política de tratamiento de datos
      </a>{' '}
      (versión {version}). Para seguir, confirma que la aceptas.{' '}
      <button
        type="button"
        onClick={() => void aceptar()}
        disabled={enviando}
        className="ml-1 rounded-full bg-sky-600 px-3 py-0.5 font-semibold text-white disabled:opacity-50"
      >
        Acepto
      </button>
    </div>
  );
}
