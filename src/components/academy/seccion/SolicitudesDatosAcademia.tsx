'use client';

import { useState } from 'react';

import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import {
  enviar,
  EstadoCarga,
  estilos,
  fmtFecha,
  Modal,
  useDatosAcademia,
} from './comun';

// Solicitudes de los titulares de datos (7.3): cada una con su fecha límite
// (alerta a 2 días o menos) y respuesta por correo al titular.

interface Solicitud {
  id: number;
  tipo: 'consulta' | 'reclamo' | 'actualizacion' | 'supresion';
  nombre: string;
  documento: string;
  email: string;
  descripcion: string;
  fechaLimite: string;
  estado: 'abierta' | 'respondida';
  respuesta: string | null;
  respondidaAt: string | null;
  createdAt: string;
}

const TIPO: Record<Solicitud['tipo'], string> = {
  consulta: 'Consulta',
  reclamo: 'Reclamo',
  actualizacion: 'Actualización',
  supresion: 'Supresión',
};

const diasPara = (f: string) => {
  const hoy = new Date();
  hoy.setHours(12, 0, 0, 0);
  return Math.round(
    (new Date(`${f}T12:00:00`).getTime() - hoy.getTime()) / 86_400_000
  );
};

export function SolicitudesDatosAcademia({ slug }: { slug: string }) {
  const api = `/api/academia/${slug}/solicitudes-datos`;
  const { data, error, isLoading, sqlPendiente, mutate } = useDatosAcademia<{
    solicitudes: Solicitud[];
  }>(api);
  const [respondiendo, setRespondiendo] = useState<Solicitud | null>(null);

  const abiertas = (data?.solicitudes ?? []).filter(
    (s) => s.estado === 'abierta'
  );

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-2xl font-bold text-[var(--ac-primario)] sm:text-3xl">
        Solicitudes de datos personales
      </h1>
      <p className="mt-1 text-sm text-white/60">
        Consultas y reclamos de los titulares (Ley 1581): 10 días hábiles para
        consultas y 15 para reclamos. Se radican en la página de política de
        datos de la academia.
      </p>
      {abiertas.some((s) => diasPara(s.fechaLimite) <= 2) && (
        <p className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-200">
          Hay solicitudes que vencen en 2 días o menos.
        </p>
      )}
      <div className="mt-6">
        {!data ? (
          <EstadoCarga
            cargando={isLoading}
            error={error}
            sqlPendiente={sqlPendiente}
            script="academy_contrato_solicitudes.sql"
          />
        ) : data.solicitudes.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/15 bg-white/[0.03] p-10 text-center text-white/50">
            No hay solicitudes.
          </p>
        ) : (
          <div className="space-y-2">
            {data.solicitudes.map((s) => {
              const dias = diasPara(s.fechaLimite);
              return (
                <div key={s.id} className={estilos.tarjeta}>
                  <div className="flex flex-wrap items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-white">
                        {TIPO[s.tipo]} · {s.nombre}
                      </p>
                      <p className="text-xs text-white/50">
                        {s.documento} · {s.email} · radicada el{' '}
                        {fmtFecha(s.createdAt)}
                      </p>
                      <p className="mt-2 text-sm whitespace-pre-line text-white/80">
                        {s.descripcion}
                      </p>
                      {s.respuesta && (
                        <p className="mt-2 rounded-lg bg-white/5 p-2 text-xs whitespace-pre-line text-white/70">
                          Respuesta ({fmtFecha(s.respondidaAt ?? '')}):{' '}
                          {s.respuesta}
                        </p>
                      )}
                    </div>
                    {s.estado === 'abierta' ? (
                      <span
                        className={`${estilos.chip} ${
                          dias <= 2
                            ? 'border-red-400/40 bg-red-400/10 text-red-300'
                            : 'border-amber-400/40 bg-amber-400/10 text-amber-300'
                        }`}
                      >
                        {dias < 0
                          ? `Vencida hace ${-dias} día(s)`
                          : `Vence ${fmtFecha(s.fechaLimite)} (${dias} día(s))`}
                      </span>
                    ) : (
                      <span
                        className={`${estilos.chip} border-emerald-400/40 bg-emerald-400/10 text-emerald-300`}
                      >
                        Respondida
                      </span>
                    )}
                  </div>
                  {s.estado === 'abierta' && (
                    <button
                      type="button"
                      onClick={() => setRespondiendo(s)}
                      className={`${estilos.boton} mt-3 h-9`}
                    >
                      Responder
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
      {respondiendo && (
        <Responder
          api={`${api}/${respondiendo.id}`}
          solicitud={respondiendo}
          onClose={() => setRespondiendo(null)}
          onSaved={async () => {
            setRespondiendo(null);
            await mutate();
          }}
        />
      )}
    </div>
  );
}

function Responder({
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
  const [respuesta, setRespuesta] = useState('');
  const [enviando, setEnviando] = useState(false);
  const responder = async () => {
    setEnviando(true);
    try {
      await enviar(api, 'PATCH', { respuesta });
      toast.success('Respuesta enviada al titular');
      await onSaved();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setEnviando(false);
    }
  };
  return (
    <Modal titulo={`Responder a ${solicitud.nombre}`} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-white/60">
          La respuesta se envía a {solicitud.email} y queda registrada.
        </p>
        <textarea
          value={respuesta}
          onChange={(e) => setRespuesta(e.target.value)}
          className={estilos.area}
        />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={estilos.botonSec}>
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => void responder()}
            disabled={enviando || respuesta.trim().length < 10}
            className={estilos.boton}
          >
            {enviando && <Loader2 className="size-4 animate-spin" />}
            Enviar respuesta
          </button>
        </div>
      </div>
    </Modal>
  );
}
