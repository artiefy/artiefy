import Link from 'next/link';

import { type TableroAcademia as Datos } from '~/server/academy/tablero';

import type { Route } from 'next';

// Tablero del super-admin de una academia (8.1): estudiantes activos,
// recaudo del mes frente a lo esperado, cartera vencida por edades y
// matrículas por programa.

const cop = (n: number) =>
  `$ ${Math.round(n).toLocaleString('es-CO', { maximumFractionDigits: 0 })}`;

export function TableroAcademia({ datos }: { datos: Datos }) {
  const mes = new Date(`${datos.mes}T12:00:00`).toLocaleDateString('es-CO', {
    month: 'long',
    year: 'numeric',
  });
  const avance = datos.esperadoMes
    ? Math.round((datos.recaudoMes / datos.esperadoMes) * 100)
    : null;
  const tarjeta =
    'rounded-2xl border border-[var(--ac-borde)] bg-[var(--ac-superficie)] p-4';

  return (
    <section className="mb-6 space-y-3 text-white">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className={tarjeta}>
          <p className="text-xs text-white/60 uppercase">Estudiantes activos</p>
          <p className="mt-1 text-2xl font-bold">{datos.estudiantesActivos}</p>
        </div>
        <div className={tarjeta}>
          <p className="text-xs text-white/60 uppercase">Recaudo de {mes}</p>
          <p className="mt-1 text-2xl font-bold text-emerald-400">
            {cop(datos.recaudoMes)}
          </p>
          <p className="text-xs text-white/50">
            Esperado {cop(datos.esperadoMes)}
            {avance != null && ` · ${avance}%`}
          </p>
          {avance != null && (
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-emerald-400"
                style={{ width: `${Math.min(avance, 100)}%` }}
              />
            </div>
          )}
        </div>
        <Link
          href={'/dashboard/super-admin/finanzas/cartera' as Route}
          className={`${tarjeta} transition-colors hover:border-[var(--ac-primario)]/50`}
        >
          <p className="text-xs text-white/60 uppercase">Cartera vencida</p>
          <p className="mt-1 text-2xl font-bold text-red-400">
            {cop(datos.carteraVencida)}
          </p>
          <p className="text-xs text-[var(--ac-primario)]">
            Ver reporte de cartera →
          </p>
        </Link>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className={tarjeta}>
          <p className="mb-2 text-sm font-semibold">
            Cartera vencida por edades
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {datos.porEdades.map((e) => (
              <div
                key={e.rango}
                className="rounded-xl border border-[var(--ac-borde)] p-2.5"
              >
                <p className="text-[11px] text-white/50">{e.rango}</p>
                <p className="text-sm font-bold">{cop(e.total)}</p>
                <p className="text-[11px] text-white/50">
                  {e.estudiantes} estudiante{e.estudiantes === 1 ? '' : 's'}
                </p>
              </div>
            ))}
          </div>
        </div>
        <div className={tarjeta}>
          <p className="mb-2 text-sm font-semibold">Matrículas por programa</p>
          {datos.matriculasPorPrograma.length === 0 ? (
            <p className="text-sm text-white/50">
              Aún no hay estudiantes matriculados en programas.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {datos.matriculasPorPrograma.slice(0, 8).map((m) => (
                <li
                  key={m.programa}
                  className="flex items-center justify-between gap-3 text-sm"
                >
                  <span className="truncate text-white/80">{m.programa}</span>
                  <span className="font-semibold">{m.estudiantes}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
