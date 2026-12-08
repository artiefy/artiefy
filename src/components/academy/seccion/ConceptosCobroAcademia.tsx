'use client';

import { useState } from 'react';

import { Loader2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import {
  enviar,
  EstadoCarga,
  estilos,
  fmtPesos,
  Modal,
  useDatosAcademia,
} from './comun';

// Finanzas › Conceptos de cobro (4.1): valor por programa y periodo, con su
// tratamiento de IVA. Los planes ya asignados no cambian al editar un
// concepto: cada plan guarda su propio valor.

type Tipo =
  | 'inscripcion'
  | 'matricula'
  | 'mensualidad'
  | 'materiales'
  | 'certificado'
  | 'recargo';

interface Concepto {
  id: number;
  tipo: Tipo;
  nombre: string;
  programaId: number | null;
  programa: string | null;
  periodo: string | null;
  valor: number;
  iva: 'excluido' | 'exento' | 'gravado';
  ivaPorcentaje: number;
}

const TIPOS: [Tipo, string][] = [
  ['inscripcion', 'Inscripción'],
  ['matricula', 'Matrícula'],
  ['mensualidad', 'Mensualidad'],
  ['materiales', 'Materiales'],
  ['certificado', 'Derechos de certificado'],
  ['recargo', 'Recargo por mora'],
];

const IVA = {
  excluido: 'Excluido de IVA',
  exento: 'Exento',
  gravado: 'Gravado',
};

export function ConceptosCobroAcademia({ slug }: { slug: string }) {
  const api = `/api/academia/${slug}/finanzas/conceptos`;
  const { data, error, isLoading, sqlPendiente, mutate } = useDatosAcademia<{
    conceptos: Concepto[];
  }>(api);
  const { data: programas } = useDatosAcademia<{
    programas: { id: number; title: string }[];
  }>(`/api/academia/${slug}/programas`);
  const [editando, setEditando] = useState<Concepto | null | undefined>();

  const borrar = async (c: Concepto) => {
    try {
      await enviar(`${api}?id=${c.id}`, 'DELETE');
      toast.success('Concepto eliminado');
      await mutate();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--ac-primario)] sm:text-3xl">
            Conceptos de cobro
          </h1>
          <p className="mt-1 text-sm text-white/60">
            Valor por programa y periodo, con su IVA. Cambiar un concepto para
            un periodo nuevo no altera los planes ya asignados.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditando(null)}
          className={estilos.boton}
        >
          <Plus className="size-4" /> Nuevo concepto
        </button>
      </div>
      <div className="mt-6">
        {!data ? (
          <EstadoCarga
            cargando={isLoading}
            error={error}
            sqlPendiente={sqlPendiente}
            script="academy_conceptos_cobro.sql"
          />
        ) : data.conceptos.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/15 bg-white/[0.03] p-10 text-center text-white/50">
            Todavía no hay conceptos.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[var(--ac-borde)]">
            <table className={estilos.tabla}>
              <thead>
                <tr>
                  <th className={estilos.th}>Concepto</th>
                  <th className={estilos.th}>Programa</th>
                  <th className={estilos.th}>Periodo</th>
                  <th className={estilos.th}>Valor</th>
                  <th className={estilos.th}>IVA</th>
                  <th className={estilos.th} />
                </tr>
              </thead>
              <tbody>
                {data.conceptos.map((c) => (
                  <tr key={c.id} className="text-white">
                    <td className={estilos.td}>
                      {c.nombre}
                      <span className="block text-xs text-white/40">
                        {TIPOS.find(([t]) => t === c.tipo)?.[1]}
                      </span>
                    </td>
                    <td className={estilos.td}>{c.programa ?? 'Todos'}</td>
                    <td className={estilos.td}>{c.periodo ?? 'Cualquiera'}</td>
                    <td className={estilos.td}>{fmtPesos(c.valor)}</td>
                    <td className={estilos.td}>
                      {IVA[c.iva]}
                      {c.iva === 'gravado' && ` ${c.ivaPorcentaje} %`}
                    </td>
                    <td
                      className={`${estilos.td} text-right whitespace-nowrap`}
                    >
                      <button
                        type="button"
                        onClick={() => setEditando(c)}
                        className="mr-2 text-xs font-semibold text-[var(--ac-primario)] hover:underline"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => void borrar(c)}
                        aria-label={`Eliminar ${c.nombre}`}
                        className="text-red-400 hover:text-red-300"
                      >
                        <Trash2 className="inline size-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {editando !== undefined && (
        <Formulario
          api={api}
          concepto={editando}
          programas={programas?.programas ?? []}
          onClose={() => setEditando(undefined)}
          onSaved={async () => {
            setEditando(undefined);
            await mutate();
          }}
        />
      )}
    </div>
  );
}

function Formulario({
  api,
  concepto,
  programas,
  onClose,
  onSaved,
}: {
  api: string;
  concepto: Concepto | null;
  programas: { id: number; title: string }[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [tipo, setTipo] = useState<Tipo>(concepto?.tipo ?? 'mensualidad');
  const [nombre, setNombre] = useState(concepto?.nombre ?? '');
  const [programaId, setProgramaId] = useState(
    concepto?.programaId ? String(concepto.programaId) : ''
  );
  const [periodo, setPeriodo] = useState(concepto?.periodo ?? '');
  const [valor, setValor] = useState(
    concepto ? concepto.valor.toLocaleString('es-CO') : ''
  );
  const [iva, setIva] = useState(concepto?.iva ?? 'excluido');
  const [ivaPct, setIvaPct] = useState(String(concepto?.ivaPorcentaje || 19));
  const [guardando, setGuardando] = useState(false);

  const guardar = async () => {
    setGuardando(true);
    try {
      await enviar(api, 'POST', {
        id: concepto?.id,
        tipo,
        nombre: nombre || TIPOS.find(([t]) => t === tipo)?.[1],
        programaId: programaId || null,
        periodo,
        valor,
        iva,
        ivaPorcentaje: Number(ivaPct),
      });
      toast.success('Concepto guardado');
      await onSaved();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal
      titulo={concepto ? 'Editar concepto' : 'Nuevo concepto'}
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className={estilos.etiqueta}>Tipo</span>
            <select
              value={tipo}
              onChange={(e) => setTipo(e.target.value as Tipo)}
              className={estilos.campo}
            >
              {TIPOS.map(([v, t]) => (
                <option key={v} value={v} className="bg-[var(--ac-fondo)]">
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={estilos.etiqueta}>Nombre</span>
            <input
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder={TIPOS.find(([t]) => t === tipo)?.[1]}
              className={estilos.campo}
            />
          </label>
          <label className="block">
            <span className={estilos.etiqueta}>Programa</span>
            <select
              value={programaId}
              onChange={(e) => setProgramaId(e.target.value)}
              className={estilos.campo}
            >
              <option value="" className="bg-[var(--ac-fondo)]">
                Todos los programas
              </option>
              {programas.map((p) => (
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
            <span className={estilos.etiqueta}>Periodo</span>
            <input
              value={periodo}
              onChange={(e) => setPeriodo(e.target.value)}
              placeholder="2027-1"
              className={estilos.campo}
            />
          </label>
          <label className="block">
            <span className={estilos.etiqueta}>Valor ($)</span>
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
            <span className={estilos.etiqueta}>IVA</span>
            <select
              value={iva}
              onChange={(e) =>
                setIva(e.target.value as 'excluido' | 'exento' | 'gravado')
              }
              className={estilos.campo}
            >
              <option value="excluido" className="bg-[var(--ac-fondo)]">
                Excluido (servicio educativo)
              </option>
              <option value="exento" className="bg-[var(--ac-fondo)]">
                Exento
              </option>
              <option value="gravado" className="bg-[var(--ac-fondo)]">
                Gravado
              </option>
            </select>
          </label>
          {iva === 'gravado' && (
            <label className="block">
              <span className={estilos.etiqueta}>% de IVA</span>
              <input
                type="number"
                min={0}
                max={100}
                value={ivaPct}
                onChange={(e) => setIvaPct(e.target.value)}
                className={estilos.campo}
              />
            </label>
          )}
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={estilos.botonSec}>
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => void guardar()}
            disabled={guardando || !valor}
            className={estilos.boton}
          >
            {guardando && <Loader2 className="size-4 animate-spin" />}
            Guardar
          </button>
        </div>
      </div>
    </Modal>
  );
}
