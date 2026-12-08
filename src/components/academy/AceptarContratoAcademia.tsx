'use client';

import { useState } from 'react';

import { useRouter } from 'next/navigation';

import { FileSignature, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

// Aceptación del contrato con Artiefy (7.4): términos de servicio y acuerdo
// de tratamiento de datos. Hasta aceptarlo, el panel de la academia no se
// puede usar.

export function AceptarContratoAcademia({
  slug,
  academia,
  version,
  texto,
}: {
  slug: string;
  academia: string;
  version: string;
  texto: string;
}) {
  const router = useRouter();
  const [nombre, setNombre] = useState('');
  const [documento, setDocumento] = useState('');
  const [cargo, setCargo] = useState('');
  const [acepto, setAcepto] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const aceptar = async () => {
    setEnviando(true);
    try {
      const res = await fetch(`/api/academia/${slug}/contrato`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre, documento, cargo }),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(j.error ?? 'No se pudo aceptar');
      toast.success('Contrato aceptado. ¡Bienvenido!');
      router.refresh();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setEnviando(false);
    }
  };

  const campo =
    'mt-1 h-10 w-full rounded-xl border border-[var(--ac-borde)] bg-[var(--ac-fondo)] px-3 text-sm text-white';
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex items-center gap-3">
        <FileSignature className="size-7 text-[var(--ac-primario)]" />
        <div>
          <h1 className="text-2xl font-bold text-[var(--ac-primario)]">
            Contrato con Artiefy
          </h1>
          <p className="text-sm text-white/60">
            Antes de usar el panel de {academia}, acepta los términos de
            servicio y el acuerdo de tratamiento de datos (versión {version}).
          </p>
        </div>
      </div>
      <div className="max-h-[45dvh] overflow-y-auto rounded-2xl border border-[var(--ac-borde)] bg-[var(--ac-superficie)] p-5 text-sm leading-relaxed whitespace-pre-line text-white/85">
        {texto}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-xs text-white/60">
          Nombre de quien acepta
          <input
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            className={campo}
          />
        </label>
        <label className="text-xs text-white/60">
          Documento
          <input
            value={documento}
            onChange={(e) => setDocumento(e.target.value)}
            className={campo}
          />
        </label>
        <label className="text-xs text-white/60">
          Cargo (opcional)
          <input
            value={cargo}
            onChange={(e) => setCargo(e.target.value)}
            placeholder="Director, representante legal…"
            className={campo}
          />
        </label>
      </div>
      <label className="flex items-start gap-2 text-sm text-white">
        <input
          type="checkbox"
          checked={acepto}
          onChange={(e) => setAcepto(e.target.checked)}
          className="mt-0.5 size-4 accent-[var(--ac-primario)]"
        />
        Acepto, en nombre de {academia}, los términos de servicio y el acuerdo
        de tratamiento de datos personales.
      </label>
      <button
        type="button"
        onClick={() => void aceptar()}
        disabled={
          !acepto || enviando || nombre.trim().length < 3 || !documento.trim()
        }
        className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--ac-primario)] px-5 text-sm font-semibold text-[var(--ac-primario-texto)] disabled:opacity-40"
      >
        {enviando && <Loader2 className="size-4 animate-spin" />}
        Aceptar y continuar
      </button>
    </div>
  );
}
