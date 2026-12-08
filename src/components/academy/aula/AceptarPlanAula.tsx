'use client';

import { useState } from 'react';

import { useRouter } from 'next/navigation';

import { CheckCircle2, FileDown, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

// Aceptación en línea del plan de pago (4.3) en el estado de cuenta del
// estudiante. Acepta el estudiante o, si es menor, su acudiente.

export function AceptarPlanAula({
  slug,
  nombreEstudiante,
  acudiente,
  terminos,
  pendiente,
  cambio,
  ultima,
}: {
  slug: string;
  nombreEstudiante: string;
  acudiente: string | null;
  terminos: string;
  pendiente: boolean;
  cambio: boolean;
  ultima: { createdAt: string; nombre: string } | null;
}) {
  const router = useRouter();
  const [quien, setQuien] = useState<'estudiante' | 'acudiente'>(
    acudiente ? 'acudiente' : 'estudiante'
  );
  const [nombre, setNombre] = useState(acudiente ?? nombreEstudiante);
  const [documento, setDocumento] = useState('');
  const [acepto, setAcepto] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const pdf = `/api/academia/${slug}/plan-aceptacion/pdf`;

  if (!pendiente) {
    if (!ultima) return null;
    return (
      <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
        <CheckCircle2 className="size-4 shrink-0" />
        <span className="flex-1">
          Plan de pago aceptado por {ultima.nombre} el{' '}
          {new Date(ultima.createdAt).toLocaleString('es-CO', {
            dateStyle: 'medium',
            timeStyle: 'short',
          })}
          .
        </span>
        <a
          href={pdf}
          className="inline-flex items-center gap-1.5 font-semibold hover:underline"
        >
          <FileDown className="size-4" /> Descargar acuerdo
        </a>
      </div>
    );
  }

  const aceptar = async () => {
    setEnviando(true);
    try {
      const res = await fetch(`/api/academia/${slug}/aula/plan-aceptacion`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ aceptadoPor: quien, nombre, documento }),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(j.error ?? 'No se pudo aceptar el plan');
      toast.success('¡Listo! Tu plan de pago quedó aceptado.');
      router.refresh();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setEnviando(false);
    }
  };

  const campo =
    'mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground';

  return (
    <section className="mt-6 rounded-2xl border border-primary/40 bg-primary/5 p-5">
      <h2 className="text-lg font-semibold text-foreground">
        {cambio ? 'Tu plan de pago cambió' : 'Acepta tu plan de pago'}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {cambio
          ? 'La academia actualizó tu plan. Revisa las cuotas de abajo y acéptalo de nuevo.'
          : 'Revisa las cuotas de abajo y acepta el plan. Quedará registrado con la fecha y la hora.'}
      </p>

      <div className="mt-4 max-h-48 space-y-2 overflow-y-auto rounded-xl border border-border/60 bg-background/60 p-3 text-sm whitespace-pre-line text-foreground/90">
        {terminos}
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <label className="text-xs text-muted-foreground">
          Acepta
          <select
            value={quien}
            onChange={(e) => {
              const v = e.target.value as 'estudiante' | 'acudiente';
              setQuien(v);
              setNombre(
                v === 'acudiente' ? (acudiente ?? '') : nombreEstudiante
              );
            }}
            className={campo}
          >
            <option value="estudiante">El estudiante</option>
            <option value="acudiente">El acudiente</option>
          </select>
        </label>
        <label className="text-xs text-muted-foreground">
          Nombre completo
          <input
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            className={campo}
          />
        </label>
        <label className="text-xs text-muted-foreground">
          Documento {quien === 'acudiente' ? '' : '(opcional)'}
          <input
            value={documento}
            onChange={(e) => setDocumento(e.target.value)}
            className={campo}
          />
        </label>
      </div>

      <label className="mt-4 flex items-start gap-2 text-sm text-foreground">
        <input
          type="checkbox"
          checked={acepto}
          onChange={(e) => setAcepto(e.target.checked)}
          className="mt-0.5 size-4 accent-[var(--ac-primario)]"
        />
        He leído los términos y acepto el plan de pago con las cuotas, fechas y
        valores del cronograma.
      </label>

      <button
        type="button"
        onClick={() => void aceptar()}
        disabled={
          !acepto ||
          enviando ||
          nombre.trim().length < 3 ||
          (quien === 'acudiente' && !documento.trim())
        }
        className="mt-4 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-[var(--ac-primario-texto)] transition hover:opacity-90 disabled:opacity-40"
      >
        {enviando && <Loader2 className="size-4 animate-spin" />}
        Aceptar plan de pago
      </button>
    </section>
  );
}
