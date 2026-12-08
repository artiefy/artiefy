'use client';

import { useState } from 'react';

import { useRouter } from 'next/navigation';

import { LifeBuoy, Loader2 } from 'lucide-react';

// Aviso fijo del modo soporte de Artiefy (2.3): quien opera es soporte, no
// la academia, y todo lo que cambie queda registrado.

export function AvisoSoporte({
  slug,
  motivo,
  expira,
}: {
  slug: string;
  motivo: string;
  expira: string;
}) {
  const router = useRouter();
  const [saliendo, setSaliendo] = useState(false);
  const salir = async () => {
    setSaliendo(true);
    await fetch(`/api/academia/${slug}/soporte`, { method: 'DELETE' }).catch(
      () => null
    );
    router.push('/');
    router.refresh();
  };
  return (
    <div className="sticky top-0 z-50 flex flex-wrap items-center gap-3 border-b border-fuchsia-400/40 bg-fuchsia-600/90 px-4 py-2 text-sm text-white">
      <LifeBuoy className="size-4 shrink-0" />
      <span className="flex-1">
        <strong>Modo soporte de Artiefy.</strong> Todo lo que cambies queda
        registrado. Motivo: {motivo}. Vence a las{' '}
        {new Date(expira).toLocaleTimeString('es-CO', {
          hour: '2-digit',
          minute: '2-digit',
        })}
        .
      </span>
      <button
        type="button"
        onClick={() => void salir()}
        disabled={saliendo}
        className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 font-semibold hover:bg-white/30"
      >
        {saliendo && <Loader2 className="size-3.5 animate-spin" />}
        Terminar soporte
      </button>
    </div>
  );
}
