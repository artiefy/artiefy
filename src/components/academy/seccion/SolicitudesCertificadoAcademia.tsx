'use client';

import { useState } from 'react';

import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import {
  enviar,
  EstadoCarga,
  estilos,
  fmtFecha,
  fmtPesos,
  Modal,
  useDatosAcademia,
} from './comun';

// Finanzas › Solicitudes de certificado (7.1): las de estudiantes con deuda
// se marcan, con el valor vencido y si pidieron acuerdo de pago. La
// decisión de la academia queda registrada con su nota y se le avisa.

interface Solicitud {
  id: number;
  userId: string;
  estudiante: string;
  email: string | null;
  tipo: string;
  comentario: string | null;
  conDeuda: boolean;
  vencido: number;
  quiereAcuerdo: boolean;
  fechaLimite: string;
  estado: 'pendiente' | 'aprobada' | 'negada';
  decisionNota: string | null;
  decididoAt: string | null;
  createdAt: string;
}

export function SolicitudesCertificadoAcademia({ slug }: { slug: string }) {
  const api = `/api/academia/${slug}/finanzas/solicitudes-certificado`;
  const { data, error, isLoading, sqlPendiente, mutate } = useDatosAcademia<{
    solicitudes: Solicitud[];
  }>(api);
  const [decidiendo, setDecidiendo] = useState<Solicitud | null>(null);

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-2xl font-bold text-[var(--ac-primario)] sm:text-3xl">
        Solicitudes de certificado
      </h1>
      <p className="mt-1 text-sm text-white/60">
        Los certificados nunca se retienen solo por deuda. Con deuda, revisa la
        solicitud y, si la pidieron, propón un acuerdo de pago desde la cartera
        del estudiante.
      </p>
      <div className="mt-6">
        {!data ? (
          <EstadoCarga
            cargando={isLoading}
            error={error}
            sqlPendiente={sqlPendiente}
            script="academy_certificados_horarios.sql"
          />
        ) : data.solicitudes.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/15 bg-white/[0.03] p-10 text-center text-white/50">
            No hay solicitudes.
          </p>
        ) : (
          <div className="space-y-2">
            {data.solicitudes.map((s) => (
              <div key={s.id} className={estilos.tarjeta}>
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-white">
                      {s.tipo} · {s.estudiante}
                    </p>
                    <p className="text-xs text-white/50">
                      {s.email} · {fmtFecha(s.createdAt)} · responder antes del{' '}
                      {fmtFecha(s.fechaLimite)}
                    </p>
                    {s.comentario && (
                      <p className="mt-1 text-sm text-white/80">
                        {s.comentario}
                      </p>
                    )}
                    {s.conDeuda && (
                      <p className="mt-1 text-sm text-amber-300">
                        Tiene {fmtPesos(s.vencido)} vencidos
                        {s.quiereAcuerdo ? ' y pidió un acuerdo de pago.' : '.'}
                      </p>
                    )}
                    {s.decisionNota && (
                      <p className="mt-1 text-xs text-white/60">
                        Decisión: {s.decisionNota}
                      </p>
                    )}
                  </div>
                  <span
                    className={`${estilos.chip} ${
                      s.estado === 'pendiente'
                        ? 'border-amber-400/40 bg-amber-400/10 text-amber-300'
                        : s.estado === 'aprobada'
                          ? 'border-emerald-400/40 bg-emerald-400/10 text-emerald-300'
                          : 'border-red-400/40 bg-red-400/10 text-red-300'
                    }`}
                  >
                    {s.estado === 'pendiente'
                      ? 'Pendiente'
                      : s.estado === 'aprobada'
                        ? 'Aprobada'
                        : 'Negada'}
                  </span>
                </div>
                {s.estado === 'pendiente' && (
                  <button
                    type="button"
                    onClick={() => setDecidiendo(s)}
                    className={`${estilos.boton} mt-3 h-9`}
                  >
                    Decidir
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      {decidiendo && (
        <Decidir
          api={`${api}/${decidiendo.id}`}
          solicitud={decidiendo}
          onClose={() => setDecidiendo(null)}
          onSaved={async () => {
            setDecidiendo(null);
            await mutate();
          }}
        />
      )}
    </div>
  );
}

function Decidir({
  api,
  solicitud,
  onClose,
  onSaved,
}: {
  api: string;
  solicitud: Solicitud;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [nota, setNota] = useState('');
  const [enviando, setEnviando] = useState(false);
  const decidir = async (estado: 'aprobada' | 'negada') => {
    setEnviando(true);
    try {
      await enviar(api, 'PATCH', { estado, nota });
      toast.success('Decisión registrada y avisada al estudiante');
      await onSaved();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setEnviando(false);
    }
  };
  return (
    <Modal
      titulo={`${solicitud.tipo} · ${solicitud.estudiante}`}
      onClose={onClose}
    >
      <div className="space-y-4">
        <label className="block">
          <span className={estilos.etiqueta}>Nota de la decisión</span>
          <textarea
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            placeholder="Se entrega el certificado; se acordó un plan de pago…"
            className={estilos.area}
          />
        </label>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => void decidir('negada')}
            disabled={enviando || nota.trim().length < 5}
            className={`${estilos.botonSec} text-red-300`}
          >
            Negar
          </button>
          <button
            type="button"
            onClick={() => void decidir('aprobada')}
            disabled={enviando || nota.trim().length < 5}
            className={estilos.boton}
          >
            {enviando && <Loader2 className="size-4 animate-spin" />}
            Aprobar
          </button>
        </div>
      </div>
    </Modal>
  );
}
