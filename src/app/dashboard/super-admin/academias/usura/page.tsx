'use client';

import { useState } from 'react';

import Link from 'next/link';

import { ArrowLeft, Loader2, Save } from 'lucide-react';
import { toast } from 'sonner';
import useSWR from 'swr';

// Tasa de usura (super-admin de Artiefy, 4.7): se carga cada mes la tasa
// certificada (efectiva anual). Es el tope del interés de mora que puede
// configurar cualquier academia.

interface Tasa {
  id: number;
  vigenteDesde: string;
  tasaEa: number;
  createdAt: string;
}

const obtener = async (url: string) => {
  const res = await fetch(url);
  const j = (await res.json().catch(() => ({}))) as {
    tasas?: Tasa[];
    vigente?: { vigenteDesde: string; tasaEa: number } | null;
    error?: string;
  };
  if (!res.ok) throw new Error(j.error ?? 'No se pudo cargar');
  return j;
};

const mesLargo = (f: string) =>
  new Date(`${f.slice(0, 10)}T12:00:00`).toLocaleDateString('es-CO', {
    month: 'long',
    year: 'numeric',
  });

const mesActual = () => {
  const hoy = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
  }).format(new Date());
  return hoy.slice(0, 7);
};

export default function TasaUsuraPage() {
  const api = '/api/super-admin/academias/usura';
  const { data, error, mutate } = useSWR(api, obtener);
  const [mes, setMes] = useState(mesActual());
  const [tasa, setTasa] = useState('');
  const [guardando, setGuardando] = useState(false);

  const guardar = async () => {
    setGuardando(true);
    try {
      const res = await fetch(api, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mes, tasaEa: Number(tasa.replace(',', '.')) }),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(j.error ?? 'No se pudo guardar');
      toast.success('Tasa de usura guardada');
      setTasa('');
      await mutate();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 text-white sm:px-6">
      <Link
        href="/dashboard/super-admin/academias"
        className="mb-4 inline-flex items-center gap-1 text-sm text-white/60 hover:text-white"
      >
        <ArrowLeft className="size-4" /> Academias
      </Link>
      <h1 className="text-3xl font-bold">Tasa de usura</h1>
      <p className="mt-1 text-white/60">
        Cárgala cada mes (efectiva anual, certificada por la Superintendencia
        Financiera). Ninguna academia puede configurar un interés de mora por
        encima de la vigente.
      </p>

      {error ? (
        <p className="mt-6 text-red-400">{(error as Error).message}</p>
      ) : !data ? (
        <p className="mt-6 flex items-center gap-2 text-white/50">
          <Loader2 className="size-4 animate-spin" /> Cargando…
        </p>
      ) : (
        <>
          <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <p className="text-sm text-white/60">Vigente hoy</p>
            <p className="mt-1 text-2xl font-bold text-[#22C4D3]">
              {data.vigente
                ? `${data.vigente.tasaEa} % E.A. · ${mesLargo(data.vigente.vigenteDesde)}`
                : 'Sin tasa cargada'}
            </p>
          </div>

          <div className="mt-4 grid gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <label className="text-sm text-white/70">
              Mes
              <input
                type="month"
                value={mes}
                onChange={(e) => setMes(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[#04101f] px-3 text-white"
              />
            </label>
            <label className="text-sm text-white/70">
              Tasa efectiva anual (%)
              <input
                inputMode="decimal"
                value={tasa}
                onChange={(e) => setTasa(e.target.value)}
                placeholder="26.76"
                className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[#04101f] px-3 text-white"
              />
            </label>
            <button
              type="button"
              onClick={() => void guardar()}
              disabled={guardando || !mes || !tasa}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[#22C4D3] px-5 font-semibold text-[#04101f] disabled:opacity-40"
            >
              {guardando ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              Guardar
            </button>
          </div>

          <div className="mt-6 overflow-hidden rounded-2xl border border-white/10">
            <table className="w-full text-sm">
              <thead className="bg-white/[0.05] text-left text-xs text-white/60 uppercase">
                <tr>
                  <th className="px-4 py-3">Mes</th>
                  <th className="px-4 py-3 text-right">Tasa E.A.</th>
                </tr>
              </thead>
              <tbody>
                {(data.tasas ?? []).length === 0 ? (
                  <tr>
                    <td
                      colSpan={2}
                      className="px-4 py-6 text-center text-white/50"
                    >
                      Todavía no hay tasas cargadas.
                    </td>
                  </tr>
                ) : (
                  data.tasas!.map((t) => (
                    <tr key={t.id} className="border-t border-white/10">
                      <td className="px-4 py-2.5 capitalize">
                        {mesLargo(t.vigenteDesde)}
                      </td>
                      <td className="px-4 py-2.5 text-right">{t.tasaEa} %</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
