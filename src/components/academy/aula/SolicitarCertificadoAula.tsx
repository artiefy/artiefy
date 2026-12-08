'use client';

import { useState } from 'react';

import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import useSWR from 'swr';

// Pedir un certificado desde el historial (7.1). Funciona aunque el
// estudiante tenga deuda: la solicitud se registra, se avisa a Finanzas y,
// si hay saldo vencido, se le ofrece pedir un acuerdo de pago.

const TIPOS = [
  'Certificado de estudios',
  'Certificado de notas',
  'Certificado de asistencia',
  'Otro',
];

interface Solicitud {
  id: number;
  tipo: string;
  estado: 'pendiente' | 'aprobada' | 'negada';
  conDeuda: boolean;
  fechaLimite: string;
  decisionNota: string | null;
  createdAt: string;
}

const ESTADO = {
  pendiente: 'En revisión',
  aprobada: 'Aprobada',
  negada: 'No aprobada',
};

export function SolicitarCertificadoAula({ slug }: { slug: string }) {
  const api = `/api/academia/${slug}/aula/solicitud-certificado`;
  const { data, mutate } = useSWR(api, async (u: string) => {
    const res = await fetch(u);
    const j = (await res.json().catch(() => ({}))) as {
      solicitudes?: Solicitud[];
    };
    return j.solicitudes ?? [];
  });
  const [tipo, setTipo] = useState(TIPOS[0]!);
  const [comentario, setComentario] = useState('');
  const [quiereAcuerdo, setQuiereAcuerdo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const enviar = async () => {
    setEnviando(true);
    try {
      const res = await fetch(api, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tipo, comentario, quiereAcuerdo }),
      });
      const j = (await res.json().catch(() => ({}))) as {
        error?: string;
        conDeuda?: boolean;
        vencido?: number;
        fechaLimite?: string;
      };
      if (!res.ok) throw new Error(j.error ?? 'No se pudo enviar');
      setAviso(
        j.conDeuda
          ? `Recibimos tu solicitud. Tienes $${(j.vencido ?? 0).toLocaleString('es-CO')} vencidos: la academia la revisará con Finanzas${quiereAcuerdo ? ' y te contactará para el acuerdo de pago' : ''}. Respuesta a más tardar el ${j.fechaLimite}.`
          : `Recibimos tu solicitud. Respuesta a más tardar el ${j.fechaLimite}.`
      );
      setComentario('');
      setQuiereAcuerdo(false);
      await mutate();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setEnviando(false);
    }
  };

  const campo =
    'mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground';
  return (
    <section className="mx-auto mb-12 max-w-5xl px-4 sm:px-6 lg:px-8">
      <div className="rounded-2xl border border-border/60 bg-card/40 p-5">
        <h2 className="text-lg font-semibold text-foreground">
          Solicitar un certificado
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Tus notas, historial y certificados nunca se retienen por deuda. Si
          tienes cuotas vencidas, la academia revisará la solicitud y puedes
          pedir un acuerdo de pago.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-xs text-muted-foreground">
            Tipo
            <select
              value={tipo}
              onChange={(e) => setTipo(e.target.value)}
              className={campo}
            >
              {TIPOS.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label className="text-xs text-muted-foreground">
            Comentario (opcional)
            <input
              value={comentario}
              onChange={(e) => setComentario(e.target.value)}
              placeholder="Para qué lo necesitas, a quién va dirigido…"
              className={campo}
            />
          </label>
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm text-foreground">
          <input
            type="checkbox"
            checked={quiereAcuerdo}
            onChange={(e) => setQuiereAcuerdo(e.target.checked)}
            className="size-4 accent-[var(--ac-primario)]"
          />
          Si tengo cuotas vencidas, quiero un acuerdo de pago.
        </label>
        {aviso && (
          <p className="mt-3 rounded-lg border border-border/60 bg-background/60 p-3 text-sm text-foreground">
            {aviso}
          </p>
        )}
        <button
          type="button"
          onClick={() => void enviar()}
          disabled={enviando}
          className="mt-4 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-[var(--ac-primario-texto)] disabled:opacity-50"
        >
          {enviando && <Loader2 className="size-4 animate-spin" />}
          Solicitar certificado
        </button>
        {!!data?.length && (
          <ul className="mt-5 divide-y divide-border/40 text-sm">
            {data.map((s) => (
              <li key={s.id} className="flex flex-wrap gap-2 py-2">
                <span className="font-medium text-foreground">{s.tipo}</span>
                <span className="text-muted-foreground">
                  · {new Date(s.createdAt).toLocaleDateString('es-CO')} ·{' '}
                  {ESTADO[s.estado]}
                </span>
                {s.decisionNota && (
                  <span className="w-full text-xs text-muted-foreground">
                    {s.decisionNota}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
