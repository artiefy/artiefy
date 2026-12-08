'use client';

import { useState } from 'react';

import Link from 'next/link';

import { Loader2 } from 'lucide-react';

// Botón de la página de invitación (2.4): acepta, crea o vincula la cuenta
// y envía las credenciales por correo.

export function AceptarInvitacion({
  slug,
  token,
}: {
  slug: string;
  token: string;
}) {
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [listo, setListo] = useState<{ vinculado?: boolean } | null>(null);

  const aceptar = async () => {
    setEnviando(true);
    setError('');
    try {
      const res = await fetch(`/api/academia/${slug}/invitacion`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const j = (await res.json().catch(() => ({}))) as {
        error?: string;
        vinculado?: boolean;
      };
      if (!res.ok) throw new Error(j.error ?? 'No se pudo aceptar');
      setListo(j);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setEnviando(false);
    }
  };

  if (listo) {
    return (
      <div className="mt-6 space-y-3 text-sm">
        <p>
          {listo.vinculado
            ? 'Listo: ya tenías cuenta y quedaste agregado. Entra con tu misma contraseña.'
            : 'Listo: te enviamos tus credenciales por correo.'}
        </p>
        <Link
          href="/sign-in"
          className="inline-flex rounded-full bg-primary px-5 py-2.5 font-semibold text-[var(--ac-primario-texto)]"
        >
          Iniciar sesión
        </Link>
      </div>
    );
  }
  return (
    <div className="mt-6 space-y-2">
      {error && <p className="text-sm text-red-500">{error}</p>}
      <button
        type="button"
        onClick={() => void aceptar()}
        disabled={enviando}
        className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 font-semibold text-[var(--ac-primario-texto)] disabled:opacity-50"
      >
        {enviando && <Loader2 className="size-4 animate-spin" />}
        Aceptar invitación
      </button>
    </div>
  );
}
