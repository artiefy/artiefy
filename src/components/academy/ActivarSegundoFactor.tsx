'use client';

import { useClerk } from '@clerk/nextjs';
import { ShieldAlert } from 'lucide-react';

// Pantalla del panel cuando la academia exige segundo factor (2.7) y la
// cuenta aún no lo tiene: abre la gestión de la cuenta de Clerk para
// activarlo y, al volver, recargar.

export function ActivarSegundoFactor() {
  const { openUserProfile } = useClerk();
  return (
    <div className="mx-auto max-w-lg space-y-4 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-6 text-center">
      <ShieldAlert className="mx-auto size-10 text-amber-300" />
      <h1 className="text-xl font-bold text-white">
        Activa el segundo factor para continuar
      </h1>
      <p className="text-sm text-white/70">
        Esta academia exige segundo factor (una app de autenticación o códigos)
        a sus administradores. Actívalo en tu cuenta, en la pestaña «Seguridad»,
        y luego recarga la página.
      </p>
      <div className="flex justify-center gap-2">
        <button
          type="button"
          onClick={() => openUserProfile()}
          className="inline-flex h-10 items-center rounded-full bg-[var(--ac-primario)] px-5 text-sm font-semibold text-[var(--ac-primario-texto)]"
        >
          Activar segundo factor
        </button>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex h-10 items-center rounded-full border border-white/20 px-5 text-sm text-white hover:bg-white/10"
        >
          Ya lo activé
        </button>
      </div>
    </div>
  );
}
