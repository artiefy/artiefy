'use client';

import { useState } from 'react';

import { Check, Loader2, Plus, Search, X } from 'lucide-react';
import { toast } from 'sonner';

import {
  enviar,
  EstadoCarga,
  estilos,
  fmtFechaHora,
  fmtPesos,
  Modal,
  useDatosAcademia,
  useEstudiantesAcademia,
} from './comun';

// Finanzas › Descuentos y becas (4.4). Cualquier super-admin crea un
// descuento (queda pendiente); solo una cuenta con permiso Finanzas lo
// aprueba o lo rechaza. Solo los aprobados bajan el valor del plan.

type Estado = 'pendiente' | 'aprobado' | 'rechazado' | 'anulado';
type Alcance = 'estudiante' | 'convenio' | 'familiar';

interface Descuento {
  id: number;
  userId: string;
  estudiante: string;
  alcance: Alcance;
  referencia: string | null;
  tipo: 'porcentaje' | 'valor';
  valor: number;
  motivo: string;
  estado: Estado;
  creadoPor: string;
  creadoPorNombre: string | null;
  revisadoPorNombre: string | null;
  revisadoAt: string | null;
  notaRevision: string | null;
  createdAt: string;
}

const ESTADOS: Record<Estado, { texto: string; clase: string }> = {
  pendiente: {
    texto: 'Pendiente de aprobación',
    clase: 'border-amber-400/40 bg-amber-400/10 text-amber-300',
  },
  aprobado: {
    texto: 'Aprobado',
    clase: 'border-emerald-400/40 bg-emerald-400/10 text-emerald-300',
  },
  rechazado: {
    texto: 'Rechazado',
    clase: 'border-red-400/40 bg-red-400/10 text-red-300',
  },
  anulado: {
    texto: 'Anulado',
    clase: 'border-white/20 bg-white/5 text-white/50',
  },
};

const ALCANCES: [Alcance, string][] = [
  ['estudiante', 'Individual'],
  ['convenio', 'Convenio'],
  ['familiar', 'Grupo familiar'],
];

const valorTexto = (d: Pick<Descuento, 'tipo' | 'valor'>) =>
  d.tipo === 'porcentaje' ? `${d.valor} %` : fmtPesos(d.valor);

export function DescuentosAcademia({ slug }: { slug: string }) {
  const api = `/api/academia/${slug}/finanzas/descuentos`;
  const { data, error, isLoading, sqlPendiente, mutate } = useDatosAcademia<{
    descuentos: Descuento[];
    puedeAprobar: boolean;
    yo: string;
  }>(api);
  const [filtro, setFiltro] = useState<Estado | 'todos'>('pendiente');
  const [busqueda, setBusqueda] = useState('');
  const [creando, setCreando] = useState(false);
  const [rechazando, setRechazando] = useState<Descuento | null>(null);
  const [trabajando, setTrabajando] = useState<number | null>(null);

  const revisar = async (d: Descuento, accion: string, nota?: string) => {
    setTrabajando(d.id);
    try {
      await enviar(`${api}/${d.id}`, 'PATCH', { accion, nota });
      toast.success(
        accion === 'aprobar'
          ? 'Descuento aprobado: ya se aplica a las cuotas'
          : accion === 'rechazar'
            ? 'Descuento rechazado'
            : 'Descuento anulado'
      );
      setRechazando(null);
      await mutate();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setTrabajando(null);
    }
  };

  const q = busqueda.trim().toLowerCase();
  const visibles = (data?.descuentos ?? []).filter(
    (d) =>
      (filtro === 'todos' || d.estado === filtro) &&
      (!q ||
        d.estudiante.toLowerCase().includes(q) ||
        (d.referencia ?? '').toLowerCase().includes(q) ||
        d.motivo.toLowerCase().includes(q))
  );
  const pendientes = (data?.descuentos ?? []).filter(
    (d) => d.estado === 'pendiente'
  ).length;

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-2xl font-bold text-[var(--ac-primario)] sm:text-3xl">
        Descuentos y becas
      </h1>
      <p className="mt-1 text-sm text-white/60">
        Todo descuento queda pendiente hasta que lo apruebe una cuenta con
        permiso Finanzas. Solo los aprobados bajan el valor del plan.
      </p>

      {data && !data.puedeAprobar && (
        <p className="mt-4 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-2.5 text-sm text-amber-200">
          Puedes crear descuentos, pero aprobarlos necesita el permiso Finanzas
          (Roles secundarios).
        </p>
      )}

      <div className="my-4 flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border border-[var(--ac-borde)] bg-white/[0.04] p-0.5 text-sm">
          {(
            [
              [
                'pendiente',
                `Pendientes${pendientes ? ` (${pendientes})` : ''}`,
              ],
              ['aprobado', 'Aprobados'],
              ['rechazado', 'Rechazados'],
              ['anulado', 'Anulados'],
              ['todos', 'Todos'],
            ] as const
          ).map(([v, t]) => (
            <button
              key={v}
              type="button"
              onClick={() => setFiltro(v)}
              className={`rounded-md px-3 py-1.5 transition-colors ${
                filtro === v
                  ? 'bg-[var(--ac-primario)]/20 text-[var(--ac-primario)]'
                  : 'text-white/50 hover:text-white'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <div className="flex items-center gap-2 rounded-lg border border-[var(--ac-borde)] bg-white/[0.04] px-3 py-1.5">
            <Search className="size-4 text-white/40" />
            <input
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar…"
              className="w-28 bg-transparent text-sm text-white placeholder:text-white/30 focus:outline-none sm:w-44"
            />
          </div>
          <button
            type="button"
            onClick={() => setCreando(true)}
            disabled={!data}
            className={estilos.boton}
          >
            <Plus className="size-4" /> Nuevo descuento
          </button>
        </div>
      </div>

      {!data ? (
        <EstadoCarga
          cargando={isLoading}
          error={error}
          sqlPendiente={sqlPendiente}
          script="academy_descuentos.sql"
        />
      ) : visibles.length === 0 ? (
        <p className="rounded-xl border border-dashed border-white/15 bg-white/[0.03] p-10 text-center text-white/50">
          {data.descuentos.length === 0
            ? 'Todavía no hay descuentos ni becas.'
            : 'Ningún descuento coincide.'}
        </p>
      ) : (
        <div className="space-y-2">
          {visibles.map((d) => (
            <div key={d.id} className={estilos.tarjeta}>
              <div className="flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-white">
                    {d.estudiante}{' '}
                    <span className="text-[var(--ac-primario)]">
                      −{valorTexto(d)}
                    </span>
                  </p>
                  <p className="mt-0.5 text-xs text-white/50">
                    {ALCANCES.find(([v]) => v === d.alcance)?.[1]}
                    {d.referencia && ` · ${d.referencia}`} · creado por{' '}
                    {d.creadoPorNombre ?? '—'} el {fmtFechaHora(d.createdAt)}
                  </p>
                  <p className="mt-2 text-sm text-white/80">{d.motivo}</p>
                  {d.revisadoAt && (
                    <p className="mt-1 text-xs text-white/50">
                      {ESTADOS[d.estado].texto} por {d.revisadoPorNombre ?? '—'}{' '}
                      el {fmtFechaHora(d.revisadoAt)}
                      {d.notaRevision && ` · ${d.notaRevision}`}
                    </p>
                  )}
                </div>
                <span className={`${estilos.chip} ${ESTADOS[d.estado].clase}`}>
                  {ESTADOS[d.estado].texto}
                </span>
              </div>
              {(d.estado === 'pendiente' || d.estado === 'aprobado') && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {d.estado === 'pendiente' && data.puedeAprobar && (
                    <>
                      <button
                        type="button"
                        onClick={() => void revisar(d, 'aprobar')}
                        disabled={trabajando === d.id}
                        className={`${estilos.boton} h-9`}
                      >
                        {trabajando === d.id ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Check className="size-4" />
                        )}
                        Aprobar
                      </button>
                      <button
                        type="button"
                        onClick={() => setRechazando(d)}
                        disabled={trabajando === d.id}
                        className={`${estilos.botonSec} h-9 text-red-300`}
                      >
                        <X className="size-4" /> Rechazar
                      </button>
                    </>
                  )}
                  {(data.puedeAprobar || d.creadoPor === data.yo) && (
                    <button
                      type="button"
                      onClick={() => void revisar(d, 'anular')}
                      disabled={trabajando === d.id}
                      className={`${estilos.botonSec} h-9`}
                    >
                      Anular
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {creando && (
        <FormularioDescuento
          api={api}
          slug={slug}
          onClose={() => setCreando(false)}
          onSaved={async () => {
            setCreando(false);
            setFiltro('pendiente');
            await mutate();
          }}
        />
      )}
      {rechazando && (
        <Rechazo
          descuento={rechazando}
          enviando={trabajando === rechazando.id}
          onClose={() => setRechazando(null)}
          onRechazar={(nota) => void revisar(rechazando, 'rechazar', nota)}
        />
      )}
    </div>
  );
}

function Rechazo({
  descuento,
  enviando,
  onClose,
  onRechazar,
}: {
  descuento: Descuento;
  enviando: boolean;
  onClose: () => void;
  onRechazar: (nota: string) => void;
}) {
  const [nota, setNota] = useState('');
  return (
    <Modal titulo="Rechazar descuento" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-white/70">
          {descuento.estudiante} · −{valorTexto(descuento)}
        </p>
        <label className="block">
          <span className={estilos.etiqueta}>Motivo del rechazo</span>
          <textarea
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            className={estilos.area}
          />
        </label>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={estilos.botonSec}>
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => onRechazar(nota)}
            disabled={enviando || !nota.trim()}
            className={estilos.boton}
          >
            {enviando && <Loader2 className="size-4 animate-spin" />}
            Rechazar
          </button>
        </div>
      </div>
    </Modal>
  );
}

function FormularioDescuento({
  api,
  slug,
  onClose,
  onSaved,
}: {
  api: string;
  slug: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const estudiantes = useEstudiantesAcademia(slug);
  const [userIds, setUserIds] = useState<string[]>([]);
  const [buscar, setBuscar] = useState('');
  const [alcance, setAlcance] = useState<Alcance>('estudiante');
  const [referencia, setReferencia] = useState('');
  const [tipo, setTipo] = useState<'porcentaje' | 'valor'>('porcentaje');
  const [valor, setValor] = useState('');
  const [motivo, setMotivo] = useState('');
  const [guardando, setGuardando] = useState(false);

  const q = buscar.trim().toLowerCase();
  const opciones = estudiantes.filter(
    (e) =>
      !q ||
      e.name.toLowerCase().includes(q) ||
      e.email.toLowerCase().includes(q)
  );
  const varios = alcance !== 'estudiante';
  const alternar = (id: string) =>
    setUserIds((l) =>
      l.includes(id) ? l.filter((x) => x !== id) : varios ? [...l, id] : [id]
    );

  const guardar = async () => {
    setGuardando(true);
    try {
      const r = (await enviar(api, 'POST', {
        userIds,
        alcance,
        referencia,
        tipo,
        valor: Number(valor.replace(/\D/g, '')),
        motivo,
      })) as { creados?: number };
      toast.success(
        `${r.creados ?? 0} descuento(s) creado(s): quedan pendientes de aprobación`
      );
      await onSaved();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal titulo="Nuevo descuento o beca" onClose={onClose}>
      <div className="max-h-[75dvh] space-y-4 overflow-y-auto pr-1">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className={estilos.etiqueta}>Tipo de descuento</span>
            <select
              value={alcance}
              onChange={(e) => {
                const v = e.target.value as Alcance;
                setAlcance(v);
                if (v === 'estudiante') setUserIds((l) => l.slice(0, 1));
              }}
              className={estilos.campo}
            >
              {ALCANCES.map(([v, t]) => (
                <option key={v} value={v} className="bg-[var(--ac-fondo)]">
                  {t}
                </option>
              ))}
            </select>
          </label>
          {varios && (
            <label className="block">
              <span className={estilos.etiqueta}>
                {alcance === 'convenio'
                  ? 'Nombre del convenio'
                  : 'Nombre del grupo familiar'}
              </span>
              <input
                value={referencia}
                onChange={(e) => setReferencia(e.target.value)}
                placeholder={
                  alcance === 'convenio' ? 'Empresa XYZ' : 'Familia Pérez'
                }
                className={estilos.campo}
              />
            </label>
          )}
          <label className="block">
            <span className={estilos.etiqueta}>Se calcula por</span>
            <select
              value={tipo}
              onChange={(e) =>
                setTipo(e.target.value as 'porcentaje' | 'valor')
              }
              className={estilos.campo}
            >
              <option value="porcentaje" className="bg-[var(--ac-fondo)]">
                Porcentaje del programa
              </option>
              <option value="valor" className="bg-[var(--ac-fondo)]">
                Valor fijo en pesos
              </option>
            </select>
          </label>
          <label className="block">
            <span className={estilos.etiqueta}>
              {tipo === 'porcentaje' ? 'Porcentaje (1 a 100)' : 'Valor ($)'}
            </span>
            <input
              inputMode="numeric"
              value={valor}
              onChange={(e) => {
                const d = e.target.value.replace(/\D/g, '');
                setValor(
                  tipo === 'valor' && d ? Number(d).toLocaleString('es-CO') : d
                );
              }}
              className={estilos.campo}
            />
          </label>
        </div>
        <label className="block">
          <span className={estilos.etiqueta}>Motivo</span>
          <textarea
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Beca por rendimiento, convenio con…, hermanos matriculados…"
            className={estilos.area}
          />
        </label>
        <div>
          <span className={estilos.etiqueta}>
            {varios ? 'Estudiantes' : 'Estudiante'}
            {userIds.length > 0 && ` (${userIds.length})`}
          </span>
          <input
            value={buscar}
            onChange={(e) => setBuscar(e.target.value)}
            placeholder="Buscar estudiante…"
            className={`${estilos.campo} mb-2`}
          />
          <div className="max-h-48 space-y-1 overflow-y-auto rounded-xl border border-[var(--ac-borde)] p-2">
            {opciones.length === 0 ? (
              <p className="p-2 text-sm text-white/40">Sin estudiantes.</p>
            ) : (
              opciones.map((e) => (
                <label
                  key={e.id}
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-white hover:bg-white/5"
                >
                  <input
                    type={varios ? 'checkbox' : 'radio'}
                    checked={userIds.includes(e.id)}
                    onChange={() => alternar(e.id)}
                    className="accent-[var(--ac-primario)]"
                  />
                  <span className="min-w-0 flex-1 truncate">{e.name}</span>
                  <span className="truncate text-xs text-white/40">
                    {e.email}
                  </span>
                </label>
              ))
            )}
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={estilos.botonSec}>
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => void guardar()}
            disabled={
              guardando ||
              userIds.length === 0 ||
              !valor ||
              motivo.trim().length < 3 ||
              (varios && !referencia.trim())
            }
            className={estilos.boton}
          >
            {guardando && <Loader2 className="size-4 animate-spin" />}
            Crear (queda pendiente)
          </button>
        </div>
      </div>
    </Modal>
  );
}
