'use client';

import { useState } from 'react';

import { Download, FileUp, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import * as XLSX from 'xlsx';

import {
  type FilaImportada,
  type ResultadoImportacion,
} from '~/server/academy/importacion';

import { enviar, Modal } from './seccion/comun';

// Gestión de Estudiantes › Importar: carga estudiantes y educadores desde un
// CSV o Excel. Primero se revisa el archivo completo (sin escribir nada) y se
// muestra qué filas entran y por qué no las demás; luego se importan por
// tandas y se puede descargar el reporte de las que fallaron.

const TANDA = 20;

const ENCABEZADOS_PLANTILLA = [
  'nombre',
  'correo',
  'rol',
  'tipo_documento',
  'numero_documento',
  'telefono',
  'cursos',
  'fecha_nacimiento',
  'ciudad',
  'acudiente_nombre',
  'acudiente_contacto',
  'acudiente_email',
];

type Crudo = Record<string, unknown>;

interface Reporte {
  fila: number;
  correo: string;
  nombre: string;
  motivo: string;
}

const boton =
  'inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[var(--ac-primario)] px-4 text-sm font-semibold text-[var(--ac-primario-texto)] disabled:opacity-40';
const botonSuave =
  'inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--ac-borde)] bg-[var(--ac-superficie)]/70 px-3 text-xs font-medium text-white hover:bg-white/10 disabled:opacity-40';

/** Lee la primera hoja de un CSV (coma o punto y coma) o Excel. */
async function leerArchivo(archivo: File): Promise<Crudo[]> {
  const esCsv = /\.(csv|txt)$/i.test(archivo.name);
  let libro: XLSX.WorkBook;
  if (esCsv) {
    const texto = (await archivo.text()).replace(/^﻿/, '');
    const primera = texto.split(/\r?\n/, 1)[0] ?? '';
    const separador =
      (primera.match(/;/g)?.length ?? 0) > (primera.match(/,/g)?.length ?? 0)
        ? ';'
        : ',';
    libro = XLSX.read(texto, { type: 'string', FS: separador, raw: true });
  } else {
    libro = XLSX.read(await archivo.arrayBuffer(), {
      type: 'array',
      cellDates: true,
    });
  }
  const hoja = libro.Sheets[libro.SheetNames[0] ?? ''];
  if (!hoja) return [];
  return XLSX.utils
    .sheet_to_json<Crudo>(hoja, {
      defval: '',
      raw: false,
      dateNF: 'yyyy-mm-dd',
    })
    .filter((f) => Object.values(f).some((v) => String(v).trim() !== ''));
}

function descargarPlantilla() {
  const hoja = XLSX.utils.aoa_to_sheet([
    ENCABEZADOS_PLANTILLA,
    [
      'Ana María Pérez Gómez',
      'ana.perez@correo.com',
      'estudiante',
      'CC',
      '1012345678',
      '3001234567',
      'Nombre exacto del curso; Otro curso',
      '2004-05-17',
      'Cali',
      '',
      '',
      '',
    ],
  ]);
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, hoja, 'Usuarios');
  XLSX.writeFile(libro, 'plantilla-importar-usuarios.xlsx');
}

function descargarReporte(filas: Reporte[]) {
  const hoja = XLSX.utils.json_to_sheet(
    filas.map((f) => ({
      Fila: f.fila,
      Correo: f.correo,
      Nombre: f.nombre,
      Motivo: f.motivo,
    }))
  );
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, hoja, 'No importadas');
  XLSX.writeFile(libro, 'importacion-filas-con-error.xlsx');
}

export function ImportarUsuariosAcademia({
  slug,
  onClose,
  onImportado,
}: {
  slug: string;
  onClose: () => void;
  onImportado: () => Promise<unknown>;
}) {
  const [nombreArchivo, setNombreArchivo] = useState('');
  const [crudas, setCrudas] = useState<Crudo[]>([]);
  const [revision, setRevision] = useState<FilaImportada[] | null>(null);
  const [revisando, setRevisando] = useState(false);
  const [enviarCorreo, setEnviarCorreo] = useState(false);
  const [progreso, setProgreso] = useState<{
    hechas: number;
    total: number;
  } | null>(null);
  const [final, setFinal] = useState<{
    ok: number;
    creados: number;
    vinculados: number;
    actualizados: number;
    reporte: Reporte[];
  } | null>(null);

  const elegirArchivo = async (archivo: File | undefined) => {
    if (!archivo) return;
    setRevision(null);
    setFinal(null);
    setNombreArchivo(archivo.name);
    setRevisando(true);
    try {
      const filas = await leerArchivo(archivo);
      if (filas.length === 0) throw new Error('El archivo está vacío.');
      setCrudas(filas);
      const r = (await enviar(
        `/api/academia/${slug}/estudiantes/importar`,
        'POST',
        { modo: 'validar', filas }
      )) as { filas?: FilaImportada[] };
      setRevision(r.filas ?? []);
    } catch (error) {
      setCrudas([]);
      toast.error((error as Error).message);
    } finally {
      setRevisando(false);
    }
  };

  const validas = revision?.filter((f) => f.estado !== 'error') ?? [];
  const conError = revision?.filter((f) => f.estado === 'error') ?? [];
  const nuevas = validas.filter((f) => f.estado === 'nuevo').length;
  const existentes = validas.length - nuevas;

  const importar = async () => {
    if (!revision || validas.length === 0) return;
    const aviso = enviarCorreo
      ? `Se enviará el correo de acceso a las cuentas nuevas.`
      : `No se enviará ningún correo; el acceso se manda después con "Reenviar acceso".`;
    if (!confirm(`¿Importar ${validas.length} fila(s)?\n\n${aviso}`)) return;

    const reporte: Reporte[] = conError.map((f) => ({
      fila: f.fila,
      correo: f.correo,
      nombre: f.nombre,
      motivo: f.motivos.join('; '),
    }));
    let ok = 0;
    let creados = 0;
    let vinculados = 0;
    let actualizados = 0;
    setProgreso({ hechas: 0, total: validas.length });

    for (let i = 0; i < validas.length; i += TANDA) {
      const tanda = validas.slice(i, i + TANDA);
      const numeros = tanda.map((f) => f.fila);
      try {
        const r = (await enviar(
          `/api/academia/${slug}/estudiantes/importar`,
          'POST',
          {
            modo: 'importar',
            filas: numeros.map((n) => crudas[n - 2]),
            numeros,
            enviarCorreo,
          }
        )) as { resultados?: ResultadoImportacion[] };
        for (const res of r.resultados ?? []) {
          if (res.ok) {
            ok++;
            if (res.accion === 'creado') creados++;
            else if (res.accion === 'vinculado') vinculados++;
            else actualizados++;
          } else {
            reporte.push({
              fila: res.fila,
              correo: res.correo,
              nombre: tanda.find((f) => f.fila === res.fila)?.nombre ?? '',
              motivo: res.motivo ?? 'Error',
            });
          }
        }
      } catch (error) {
        for (const f of tanda) {
          reporte.push({
            fila: f.fila,
            correo: f.correo,
            nombre: f.nombre,
            motivo: (error as Error).message,
          });
        }
      }
      setProgreso({
        hechas: Math.min(i + TANDA, validas.length),
        total: validas.length,
      });
    }

    reporte.sort((a, b) => a.fila - b.fila);
    setProgreso(null);
    setFinal({ ok, creados, vinculados, actualizados, reporte });
    await onImportado();
  };

  const ocupado = revisando || progreso !== null;

  return (
    <Modal
      titulo="Importar estudiantes y educadores"
      onClose={ocupado ? () => undefined : onClose}
      ancho="max-w-4xl"
    >
      <div className="space-y-4 text-sm text-white/80">
        {!final && (
          <>
            <p>
              Sube un <strong>Excel</strong> o <strong>CSV</strong> con una fila
              por persona. Obligatorios: <code>nombre</code> (o{' '}
              <code>nombres</code> y <code>apellidos</code>) y{' '}
              <code>correo</code>. Opcionales: <code>rol</code> (estudiante o
              educador; si falta, estudiante), documento, teléfono,{' '}
              <code>cursos</code> (nombres exactos separados por <code>;</code>)
              y las demás columnas de la lista.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <label className={`${botonSuave} cursor-pointer`}>
                <FileUp className="size-4" />
                {nombreArchivo || 'Elegir archivo'}
                <input
                  type="file"
                  accept=".csv,.txt,.xlsx,.xls"
                  className="hidden"
                  disabled={ocupado}
                  onChange={(e) => {
                    void elegirArchivo(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
              <button
                type="button"
                onClick={descargarPlantilla}
                className={botonSuave}
              >
                <Download className="size-4" /> Descargar plantilla
              </button>
              {revisando && (
                <span className="inline-flex items-center gap-2 text-white/60">
                  <Loader2 className="size-4 animate-spin" /> Revisando…
                </span>
              )}
            </div>
          </>
        )}

        {revision && !final && (
          <>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2">
                <div className="text-xl font-bold text-emerald-300">
                  {nuevas}
                </div>
                <div className="text-xs text-white/60">nuevas</div>
              </div>
              <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-2">
                <div className="text-xl font-bold text-sky-300">
                  {existentes}
                </div>
                <div className="text-xs text-white/60">
                  ya están (se actualizan sus datos)
                </div>
              </div>
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-2">
                <div className="text-xl font-bold text-red-300">
                  {conError.length}
                </div>
                <div className="text-xs text-white/60">con error</div>
              </div>
            </div>

            <div className="max-h-[38dvh] overflow-auto rounded-xl border border-[var(--ac-borde)]">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-[var(--ac-superficie)] text-white/60">
                  <tr>
                    <th className="px-2 py-1.5">Fila</th>
                    <th className="px-2 py-1.5">Nombre</th>
                    <th className="px-2 py-1.5">Correo</th>
                    <th className="px-2 py-1.5">Rol</th>
                    <th className="px-2 py-1.5">Resultado</th>
                  </tr>
                </thead>
                <tbody>
                  {[...conError, ...validas].slice(0, 300).map((f) => (
                    <tr
                      key={f.fila}
                      className="border-t border-[var(--ac-borde)]"
                    >
                      <td className="px-2 py-1.5 text-white/50">{f.fila}</td>
                      <td className="px-2 py-1.5">{f.nombre || '—'}</td>
                      <td className="px-2 py-1.5">{f.correo || '—'}</td>
                      <td className="px-2 py-1.5">{f.rol ?? '—'}</td>
                      <td className="px-2 py-1.5">
                        {f.estado === 'error' ? (
                          <span className="text-red-300">
                            {f.motivos.join('; ')}
                          </span>
                        ) : f.estado === 'existe' ? (
                          <span className="text-sky-300">Ya está</span>
                        ) : (
                          <span className="text-emerald-300">
                            Nueva
                            {f.cursos.length > 0
                              ? ` · ${f.cursos.length} curso(s)`
                              : ''}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {revision.length > 300 && (
              <p className="text-xs text-white/50">
                Se muestran 300 de {revision.length} filas (primero las que
                tienen error).
              </p>
            )}

            <label className="flex items-start gap-2 select-none">
              <input
                type="checkbox"
                className="mt-0.5 size-4"
                checked={enviarCorreo}
                disabled={ocupado}
                onChange={(e) => setEnviarCorreo(e.target.checked)}
              />
              <span>
                Enviar ahora el correo de acceso a las cuentas nuevas.
                <span className="block text-xs text-white/50">
                  Déjalo sin marcar en una migración: las cuentas quedan creadas
                  y el acceso se manda cuando quieras con &quot;Reenviar
                  acceso&quot; (genera una contraseña nueva).
                </span>
              </span>
            </label>

            <div className="flex flex-wrap items-center justify-end gap-2">
              {conError.length > 0 && (
                <button
                  type="button"
                  className={botonSuave}
                  onClick={() =>
                    descargarReporte(
                      conError.map((f) => ({
                        fila: f.fila,
                        correo: f.correo,
                        nombre: f.nombre,
                        motivo: f.motivos.join('; '),
                      }))
                    )
                  }
                >
                  <Download className="size-4" /> Filas con error
                </button>
              )}
              <button
                type="button"
                className={boton}
                disabled={ocupado || validas.length === 0}
                onClick={() => void importar()}
              >
                {progreso && <Loader2 className="size-4 animate-spin" />}
                {progreso
                  ? `Importando ${progreso.hechas}/${progreso.total}…`
                  : `Importar ${validas.length} fila(s)`}
              </button>
            </div>
          </>
        )}

        {final && (
          <div className="space-y-3">
            <p className="text-base text-white">
              ✅ Importadas: <strong>{final.ok}</strong>{' '}
              <span className="text-white/60">
                ({final.creados} creadas, {final.vinculados} vinculadas,{' '}
                {final.actualizados} actualizadas)
              </span>
            </p>
            {final.reporte.length > 0 ? (
              <p className="text-red-300">
                ❌ No importadas: <strong>{final.reporte.length}</strong>
              </p>
            ) : (
              <p className="text-white/60">Todas las filas se importaron.</p>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              {final.reporte.length > 0 && (
                <button
                  type="button"
                  className={botonSuave}
                  onClick={() => descargarReporte(final.reporte)}
                >
                  <Download className="size-4" /> Descargar reporte
                </button>
              )}
              <button type="button" className={boton} onClick={onClose}>
                Cerrar
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
