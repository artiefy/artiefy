'use client';

import { useState } from 'react';

import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { enviar, estilos, Modal, useDatosAcademia } from './seccion/comun';

// Matrícula en un solo paso (3.4): programa, grupo, plan de cuotas y
// constancia de aceptación (presencial o en línea).

export function MatriculaEnUnPaso({
  slug,
  userId,
  nombre,
  valorActual,
  onClose,
  onListo,
}: {
  slug: string;
  userId: string;
  nombre: string;
  valorActual: number;
  onClose: () => void;
  onListo: () => Promise<void>;
}) {
  const { data: programas } = useDatosAcademia<{
    programas: { id: number; title: string }[];
  }>(`/api/academia/${slug}/programas`);
  const { data: grupos } = useDatosAcademia<{
    grupos: { id: number; nombre: string; cupo: number | null }[];
  }>(`/api/academia/${slug}/grupos`);
  const { data: planes } = useDatosAcademia<{
    planes: { id: number; nombre: string }[];
  }>(`/api/academia/${slug}/finanzas/planes`);

  const [programaId, setProgramaId] = useState('');
  const [grupoId, setGrupoId] = useState('');
  const [valor, setValor] = useState(
    valorActual ? valorActual.toLocaleString('es-CO') : ''
  );
  const [fechaInicio, setFechaInicio] = useState('');
  const [planId, setPlanId] = useState('');
  const [aceptacion, setAceptacion] = useState<'presencial' | 'en_linea'>(
    'en_linea'
  );
  const [aceptadoPor, setAceptadoPor] = useState<'estudiante' | 'acudiente'>(
    'estudiante'
  );
  const [quien, setQuien] = useState(nombre);
  const [documento, setDocumento] = useState('');
  const [confirmo, setConfirmo] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const matricular = async () => {
    setGuardando(true);
    try {
      const r = (await enviar(
        `/api/academia/${slug}/estudiantes/matricula`,
        'POST',
        {
          userId,
          programaId: Number(programaId),
          grupoId: grupoId ? Number(grupoId) : null,
          valorPrograma: valor,
          fechaInicio,
          planId: planId ? Number(planId) : null,
          aceptacion,
          aceptadoPor,
          nombre: quien,
          documento,
          confirmo,
        }
      )) as {
        programa?: string;
        grupo?: { nombre: string; enEspera: boolean } | null;
        aceptacionId?: number | null;
      };
      toast.success(`Matriculado en ${r.programa ?? 'el programa'}`, {
        description: [
          r.grupo &&
            (r.grupo.enEspera
              ? `Grupo ${r.grupo.nombre} lleno: quedó en lista de espera.`
              : `Grupo ${r.grupo.nombre}.`),
          r.aceptacionId
            ? 'Constancia de aceptación registrada.'
            : 'Debe aceptar el plan en su estado de cuenta.',
        ]
          .filter(Boolean)
          .join(' '),
      });
      await onListo();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal titulo={`Matrícula · ${nombre}`} onClose={onClose}>
      <div className="max-h-[75dvh] space-y-4 overflow-y-auto pr-1">
        <p className="text-sm text-white/60">
          En un solo paso: cursos del programa, grupo, plan de cuotas y
          constancia de aceptación.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className={estilos.etiqueta}>Programa</span>
            <select
              value={programaId}
              onChange={(e) => setProgramaId(e.target.value)}
              className={estilos.campo}
            >
              <option value="" className="bg-[var(--ac-fondo)]">
                Elige…
              </option>
              {(programas?.programas ?? []).map((p) => (
                <option
                  key={p.id}
                  value={p.id}
                  className="bg-[var(--ac-fondo)]"
                >
                  {p.title}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={estilos.etiqueta}>Grupo (opcional)</span>
            <select
              value={grupoId}
              onChange={(e) => setGrupoId(e.target.value)}
              className={estilos.campo}
            >
              <option value="" className="bg-[var(--ac-fondo)]">
                Sin grupo
              </option>
              {(grupos?.grupos ?? []).map((g) => (
                <option
                  key={g.id}
                  value={g.id}
                  className="bg-[var(--ac-fondo)]"
                >
                  {g.nombre}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={estilos.etiqueta}>Valor del programa ($)</span>
            <input
              inputMode="numeric"
              value={valor}
              onChange={(e) => {
                const d = e.target.value.replace(/\D/g, '');
                setValor(d ? Number(d).toLocaleString('es-CO') : '');
              }}
              className={estilos.campo}
            />
          </label>
          <label className="block">
            <span className={estilos.etiqueta}>Fecha de inicio</span>
            <input
              type="date"
              value={fechaInicio}
              onChange={(e) => setFechaInicio(e.target.value)}
              className={estilos.campo}
            />
          </label>
          <label className="block sm:col-span-2">
            <span className={estilos.etiqueta}>Plan de pago</span>
            <select
              value={planId}
              onChange={(e) => setPlanId(e.target.value)}
              className={estilos.campo}
            >
              <option value="" className="bg-[var(--ac-fondo)]">
                Mantener el número de cuotas actual
              </option>
              {(planes?.planes ?? []).map((p) => (
                <option
                  key={p.id}
                  value={p.id}
                  className="bg-[var(--ac-fondo)]"
                >
                  {p.nombre}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="space-y-2 rounded-xl border border-[var(--ac-borde)] p-3">
          <span className={estilos.etiqueta}>Aceptación del plan</span>
          <label className="flex items-center gap-2 text-sm text-white">
            <input
              type="radio"
              checked={aceptacion === 'en_linea'}
              onChange={() => setAceptacion('en_linea')}
              className="accent-[var(--ac-primario)]"
            />
            La acepta en línea desde su estado de cuenta
          </label>
          <label className="flex items-center gap-2 text-sm text-white">
            <input
              type="radio"
              checked={aceptacion === 'presencial'}
              onChange={() => setAceptacion('presencial')}
              className="accent-[var(--ac-primario)]"
            />
            La aceptó presencialmente (registrar la constancia ahora)
          </label>
          {aceptacion === 'presencial' && (
            <div className="grid gap-2 sm:grid-cols-3">
              <select
                value={aceptadoPor}
                onChange={(e) =>
                  setAceptadoPor(e.target.value as 'estudiante' | 'acudiente')
                }
                className={estilos.campo}
              >
                <option value="estudiante" className="bg-[var(--ac-fondo)]">
                  El estudiante
                </option>
                <option value="acudiente" className="bg-[var(--ac-fondo)]">
                  El acudiente
                </option>
              </select>
              <input
                value={quien}
                onChange={(e) => setQuien(e.target.value)}
                placeholder="Nombre completo"
                className={estilos.campo}
              />
              <input
                value={documento}
                onChange={(e) => setDocumento(e.target.value)}
                placeholder="Documento"
                className={estilos.campo}
              />
              <label className="flex items-start gap-2 text-xs text-white/70 sm:col-span-3">
                <input
                  type="checkbox"
                  checked={confirmo}
                  onChange={(e) => setConfirmo(e.target.checked)}
                  className="mt-0.5 accent-[var(--ac-primario)]"
                />
                Confirmo que la persona leyó los términos y aceptó el plan de
                pago con sus cuotas, fechas y valores.
              </label>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={estilos.botonSec}>
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => void matricular()}
            disabled={
              guardando ||
              !programaId ||
              !valor ||
              !fechaInicio ||
              (aceptacion === 'presencial' &&
                (!confirmo || quien.trim().length < 3))
            }
            className={estilos.boton}
          >
            {guardando && <Loader2 className="size-4 animate-spin" />}
            Matricular
          </button>
        </div>
      </div>
    </Modal>
  );
}
