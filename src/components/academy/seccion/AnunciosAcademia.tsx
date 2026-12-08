'use client';

import { useState } from 'react';

import { Loader2, Send } from 'lucide-react';
import { toast } from 'sonner';

import {
  enviar,
  EstadoCarga,
  estilos,
  fmtFechaHora,
  useDatosAcademia,
} from './comun';

// Estudiantes › Anuncios (8.4): correo con la marca de la academia a un
// grupo, un programa o todos, con o sin acudientes, y el historial de cada
// envío (entregados y fallidos).

interface Anuncio {
  id: number;
  destinoNombre: string;
  asunto: string;
  mensaje: string;
  incluirAcudientes: boolean;
  total: number;
  entregados: number;
  fallidos: number;
  createdAt: string;
  envios: {
    email: string;
    tipo: 'estudiante' | 'acudiente';
    estado: 'entregado' | 'fallido';
    error: string | null;
  }[];
}

export function AnunciosAcademia({ slug }: { slug: string }) {
  const api = `/api/academia/${slug}/anuncios`;
  const { data, error, isLoading, sqlPendiente, mutate } = useDatosAcademia<{
    anuncios: Anuncio[];
  }>(api);
  const { data: grupos } = useDatosAcademia<{
    grupos: { id: number; nombre: string }[];
  }>(`/api/academia/${slug}/grupos`);
  const { data: programas } = useDatosAcademia<{
    programas: { id: number; title: string }[];
  }>(`/api/academia/${slug}/programas`);

  const [destino, setDestino] = useState('todos');
  const [asunto, setAsunto] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [acudientes, setAcudientes] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [abierto, setAbierto] = useState<number | null>(null);

  const mandar = async () => {
    setEnviando(true);
    try {
      const [tipo, id] = destino.split(':');
      const r = (await enviar(api, 'POST', {
        destinoTipo: tipo,
        destinoId: id ? Number(id) : null,
        asunto,
        mensaje,
        incluirAcudientes: acudientes,
      })) as { entregados?: number; fallidos?: number };
      toast.success(
        `Anuncio enviado: ${r.entregados ?? 0} entregados${r.fallidos ? `, ${r.fallidos} fallidos` : ''}`
      );
      setAsunto('');
      setMensaje('');
      await mutate();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-2xl font-bold text-[var(--ac-primario)] sm:text-3xl">
        Anuncios
      </h1>
      <p className="mt-1 text-sm text-white/60">
        Correo con la marca de la academia a un grupo, un programa o todos los
        estudiantes activos. Queda el historial de cada envío.
      </p>

      <section className={`${estilos.tarjeta} mt-5 space-y-3`}>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className={estilos.etiqueta}>Para</span>
            <select
              value={destino}
              onChange={(e) => setDestino(e.target.value)}
              className={estilos.campo}
            >
              <option value="todos" className="bg-[var(--ac-fondo)]">
                Todos los estudiantes activos
              </option>
              {(grupos?.grupos ?? []).map((g) => (
                <option
                  key={`g${g.id}`}
                  value={`grupo:${g.id}`}
                  className="bg-[var(--ac-fondo)]"
                >
                  Grupo · {g.nombre}
                </option>
              ))}
              {(programas?.programas ?? []).map((p) => (
                <option
                  key={`p${p.id}`}
                  value={`programa:${p.id}`}
                  className="bg-[var(--ac-fondo)]"
                >
                  Programa · {p.title}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={estilos.etiqueta}>Asunto</span>
            <input
              value={asunto}
              onChange={(e) => setAsunto(e.target.value)}
              className={estilos.campo}
            />
          </label>
        </div>
        <label className="block">
          <span className={estilos.etiqueta}>Mensaje</span>
          <textarea
            value={mensaje}
            onChange={(e) => setMensaje(e.target.value)}
            className={`${estilos.area} min-h-32`}
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-white/80">
          <input
            type="checkbox"
            checked={acudientes}
            onChange={(e) => setAcudientes(e.target.checked)}
            className="size-4 accent-[var(--ac-primario)]"
          />
          Enviar también a los acudientes
        </label>
        <button
          type="button"
          onClick={() => void mandar()}
          disabled={
            enviando || asunto.trim().length < 3 || mensaje.trim().length < 5
          }
          className={estilos.boton}
        >
          {enviando ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Send className="size-4" />
          )}
          Enviar anuncio
        </button>
      </section>

      <h2 className="mt-8 mb-3 text-lg font-semibold text-white">Historial</h2>
      {!data ? (
        <EstadoCarga
          cargando={isLoading}
          error={error}
          sqlPendiente={sqlPendiente}
          script="academy_anuncios_suscripcion.sql"
        />
      ) : data.anuncios.length === 0 ? (
        <p className="text-sm text-white/50">Todavía no hay anuncios.</p>
      ) : (
        <div className="space-y-2">
          {data.anuncios.map((a) => (
            <div key={a.id} className={estilos.tarjeta}>
              <button
                type="button"
                onClick={() => setAbierto(abierto === a.id ? null : a.id)}
                className="flex w-full flex-wrap items-center gap-3 text-left"
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-white">
                    {a.asunto}
                  </span>
                  <span className="text-xs text-white/50">
                    {a.destinoNombre}
                    {a.incluirAcudientes && ' y acudientes'} ·{' '}
                    {fmtFechaHora(a.createdAt)}
                  </span>
                </span>
                <span className="text-xs text-emerald-300">
                  {a.entregados} entregados
                </span>
                {a.fallidos > 0 && (
                  <span className="text-xs text-red-300">
                    {a.fallidos} fallidos
                  </span>
                )}
              </button>
              {abierto === a.id && (
                <ul className="mt-3 max-h-64 space-y-1 overflow-y-auto text-xs">
                  {a.envios.map((e) => (
                    <li key={e.email} className="flex flex-wrap gap-2">
                      <span
                        className={
                          e.estado === 'entregado'
                            ? 'text-emerald-300'
                            : 'text-red-300'
                        }
                      >
                        {e.estado === 'entregado' ? 'Entregado' : 'Fallido'}
                      </span>
                      <span className="text-white/80">{e.email}</span>
                      <span className="text-white/40">({e.tipo})</span>
                      {e.error && (
                        <span className="text-red-300/70">{e.error}</span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
