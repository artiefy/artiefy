'use client';

import { useState } from 'react';

import { LifeBuoy, Loader2, Save } from 'lucide-react';
import useSWR from 'swr';

import { urlAcademia } from '~/lib/academy/host';

// Panel de Artiefy › academia: modo soporte (2.3) y estado de la
// suscripción de la academia con Artiefy (5.9).

interface Sesion {
  id: number;
  email: string;
  motivo: string;
  inicio: string;
  expira: string;
  fin: string | null;
}

const obtener = async <T,>(url: string): Promise<T> => {
  const res = await fetch(url);
  const j = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(j.error ?? 'No se pudo cargar');
  return j;
};

const fecha = (iso: string) =>
  new Date(iso).toLocaleString('es-CO', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

export function SoporteYSuscripcion({
  academiaId,
  slug,
}: {
  academiaId: number;
  slug: string;
}) {
  const base = `/api/super-admin/academias/${academiaId}`;
  const soporte = useSWR(`${base}/soporte`, (u: string) =>
    obtener<{ sesiones: Sesion[] }>(u)
  );
  const suscripcion = useSWR(`${base}/suscripcion`, (u: string) =>
    obtener<{ estado: 'al_dia' | 'mora' | 'suspendida'; nota: string | null }>(
      u
    )
  );
  const [motivo, setMotivo] = useState('');
  const [estado, setEstado] = useState<string | null>(null);
  const [nota, setNota] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const entrar = async () => {
    setOcupado(true);
    setAviso(null);
    try {
      const res = await fetch(`${base}/soporte`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ motivo }),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(j.error ?? 'No se pudo iniciar');
      setMotivo('');
      await soporte.mutate();
      window.open(
        urlAcademia(slug, '/dashboard/super-admin', window.location.origin),
        '_blank'
      );
    } catch (e) {
      setAviso((e as Error).message);
    } finally {
      setOcupado(false);
    }
  };

  const guardarSuscripcion = async () => {
    setOcupado(true);
    setAviso(null);
    try {
      const res = await fetch(`${base}/suscripcion`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          estado: estado ?? suscripcion.data?.estado,
          nota: nota ?? suscripcion.data?.nota ?? '',
        }),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(j.error ?? 'No se pudo guardar');
      await suscripcion.mutate();
      setAviso('Suscripción guardada.');
    } catch (e) {
      setAviso((e as Error).message);
    } finally {
      setOcupado(false);
    }
  };

  const activa = soporte.data?.sesiones.find(
    (s) => !s.fin && new Date(s.expira) > new Date()
  );
  const campo =
    'h-10 w-full rounded-xl border border-white/15 bg-transparent px-3 text-sm text-white placeholder:text-white/30 focus:outline-none';

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <h2 className="flex items-center gap-2 text-lg font-bold text-white">
          <LifeBuoy className="size-5" /> Modo soporte
        </h2>
        <p className="mt-1 text-sm text-white/50">
          Entra al panel de la academia como soporte por 2 horas. Ve un aviso
          fijo y todo lo que cambies queda registrado.
        </p>
        {activa ? (
          <p className="mt-3 text-sm text-fuchsia-300">
            Sesión activa hasta {fecha(activa.expira)} · {activa.motivo}
          </p>
        ) : null}
        <div className="mt-3 flex gap-2">
          <input
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Motivo (ticket, solicitud…)"
            className={campo}
          />
          <button
            type="button"
            onClick={() => void entrar()}
            disabled={ocupado || (!activa && motivo.trim().length < 5)}
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-fuchsia-600 px-4 text-sm font-semibold text-white disabled:opacity-50"
          >
            {ocupado && <Loader2 className="size-4 animate-spin" />}
            {activa ? 'Abrir panel' : 'Entrar en modo soporte'}
          </button>
        </div>
        {!!soporte.data?.sesiones.length && (
          <ul className="mt-4 max-h-40 space-y-1 overflow-y-auto text-xs text-white/60">
            {soporte.data.sesiones.map((s) => (
              <li key={s.id}>
                {fecha(s.inicio)} · {s.email} · {s.motivo}
                {s.fin ? ` · terminó ${fecha(s.fin)}` : ''}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <h2 className="text-lg font-bold text-white">
          Suscripción con Artiefy
        </h2>
        <p className="mt-1 text-sm text-white/50">
          En mora, la academia pierde las funciones de gestión pero puede
          exportar sus datos. Suspendida, sus estudiantes ven un aviso neutral.
          Nunca se borra nada.
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-[160px_1fr_auto]">
          <select
            value={estado ?? suscripcion.data?.estado ?? 'al_dia'}
            onChange={(e) => setEstado(e.target.value)}
            className={`${campo} [&>option]:bg-[#061c37]`}
          >
            <option value="al_dia">Al día</option>
            <option value="mora">En mora</option>
            <option value="suspendida">Suspendida</option>
          </select>
          <input
            value={nota ?? suscripcion.data?.nota ?? ''}
            onChange={(e) => setNota(e.target.value)}
            placeholder="Nota (opcional)"
            className={campo}
          />
          <button
            type="button"
            onClick={() => void guardarSuscripcion()}
            disabled={ocupado || !suscripcion.data}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#22C4D3] px-4 text-sm font-semibold text-[#04101f] disabled:opacity-50"
          >
            <Save className="size-4" /> Guardar
          </button>
        </div>
      </section>
      {aviso && <p className="text-sm text-white/70 lg:col-span-2">{aviso}</p>}
    </div>
  );
}
