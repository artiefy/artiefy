'use client';

import { useState } from 'react';

import { useRouter } from 'next/navigation';

import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

// Acuerdo de pago propuesto por la academia (4.8), en el estado de cuenta
// del estudiante: al aceptarlo, las cuotas vencidas quedan "en acuerdo" y
// vuelve a estar al día mientras pague las cuotas nuevas.

const cop = (n: number) => `$ ${Math.round(n).toLocaleString('es-CO')}`;
const fecha = (f: string) =>
  new Date(`${f.slice(0, 10)}T12:00:00`).toLocaleDateString('es-CO', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

export function AceptarAcuerdoAula({
  slug,
  nombreEstudiante,
  acuerdo,
}: {
  slug: string;
  nombreEstudiante: string;
  acuerdo: {
    saldo: number;
    originales: string[];
    cuotas: { concepto: string; fecha: string; valor: number }[];
  };
}) {
  const router = useRouter();
  const [nombre, setNombre] = useState(nombreEstudiante);
  const [acepto, setAcepto] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const aceptar = async () => {
    setEnviando(true);
    try {
      const res = await fetch(`/api/academia/${slug}/aula/acuerdo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre }),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(j.error ?? 'No se pudo aceptar el acuerdo');
      toast.success('¡Listo! Tu acuerdo de pago quedó aceptado.');
      router.refresh();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <section className="mt-6 rounded-2xl border border-violet-500/40 bg-violet-500/5 p-5">
      <h2 className="text-lg font-semibold text-foreground">
        La academia te propone un acuerdo de pago
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Tu saldo vencido de {cop(acuerdo.saldo)} (
        {acuerdo.originales.join(', ')}) se paga en estas cuotas. Al aceptarlo,
        vuelves a estar al día mientras las pagues a tiempo.
      </p>
      <ul className="mt-4 divide-y divide-border/50 rounded-xl border border-border/60 bg-background/60 text-sm">
        {acuerdo.cuotas.map((c) => (
          <li
            key={c.concepto}
            className="flex justify-between gap-3 px-3 py-2 text-foreground"
          >
            <span>
              {c.concepto} · vence el {fecha(c.fecha)}
            </span>
            <strong>{cop(c.valor)}</strong>
          </li>
        ))}
      </ul>
      <label className="mt-4 block max-w-sm text-xs text-muted-foreground">
        Nombre completo de quien acepta
        <input
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
        />
      </label>
      <label className="mt-3 flex items-start gap-2 text-sm text-foreground">
        <input
          type="checkbox"
          checked={acepto}
          onChange={(e) => setAcepto(e.target.checked)}
          className="mt-0.5 size-4 accent-[var(--ac-primario)]"
        />
        Acepto el acuerdo de pago con las cuotas, fechas y valores de arriba.
      </label>
      <button
        type="button"
        onClick={() => void aceptar()}
        disabled={!acepto || enviando || nombre.trim().length < 3}
        className="mt-4 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-[var(--ac-primario-texto)] transition hover:opacity-90 disabled:opacity-40"
      >
        {enviando && <Loader2 className="size-4 animate-spin" />}
        Aceptar acuerdo
      </button>
    </section>
  );
}
