'use client';
import { useCallback, useEffect, useState } from 'react';

import { createPortal } from 'react-dom';
import { toast } from 'sonner';

import { Button } from '~/components/educators/ui/button';
import { Card, CardContent } from '~/components/educators/ui/card';
import { Input } from '~/components/educators/ui/input';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '~/components/educators/ui/tabs';

interface RespuestaArchivo {
  fileName: string;
  submittedAt: string;
  userId: string;
  userName: string;
  status: string;
  grade: number | null;
  fileContent: string; // ✅ Agregar esto
  comment?: string;
}

const ITEMS_PER_PAGE = 6;

// Entrega por enlace (URL externa) en vez de archivo subido a S3.
const esEnlace = (r: RespuestaArchivo) =>
  Boolean(
    r.fileContent?.startsWith('http') &&
    !r.fileContent.includes('amazonaws.com')
  );

// El archivo está en S3 (otro dominio, donde `download` no funciona): la ruta
// lo entrega firmado como descarga o para verlo en el modal.
const urlArchivo = (r: RespuestaArchivo, modo: 'ver' | 'descargar') =>
  `/api/educadores/archivo-respuesta?${new URLSearchParams({
    url: r.fileContent,
    modo,
    nombre: r.fileName,
  }).toString()}`;

const tipoVista = (r: RespuestaArchivo) => {
  if (esEnlace(r)) return 'enlace';
  const ext = (r.fileName || r.fileContent).split('?')[0]?.split('.').pop();
  const e = (ext ?? '').toLowerCase();
  if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'avif'].includes(e))
    return 'imagen';
  if (e === 'pdf') return 'pdf';
  if (['mp4', 'webm', 'mov', 'm4v', 'ogg'].includes(e)) return 'video';
  if (['mp3', 'wav', 'm4a', 'aac'].includes(e)) return 'audio';
  return 'otro';
};

type PaginatedGridProps = {
  items: [string, RespuestaArchivo][];
  emptyMsg: string;
  renderItem: (item: [string, RespuestaArchivo]) => React.ReactNode;
};

function PaginatedGrid({ items, emptyMsg, renderItem }: PaginatedGridProps) {
  const [page, setPage] = useState(0);
  const totalPages = Math.ceil(items.length / ITEMS_PER_PAGE);
  const paginated = items.slice(
    page * ITEMS_PER_PAGE,
    (page + 1) * ITEMS_PER_PAGE
  );

  if (items.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-slate-400">{emptyMsg}</p>
    );
  }

  return (
    <>
      <div
        className="
          grid gap-4
          md:grid-cols-2
          xl:grid-cols-3
        "
      >
        {paginated.map(renderItem)}
      </div>
      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page === 0}
            onClick={() => setPage((p) => p - 1)}
            className="
              h-8 rounded-lg border-slate-700 bg-slate-800 text-xs
              text-slate-300
              hover:bg-slate-700
              disabled:opacity-40
            "
          >
            Anterior
          </Button>
          <span className="px-2 text-xs text-slate-400">
            {page + 1} / {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages - 1}
            onClick={() => setPage((p) => p + 1)}
            className="
              h-8 rounded-lg border-slate-700 bg-slate-800 text-xs
              text-slate-300
              hover:bg-slate-700
              disabled:opacity-40
            "
          >
            Siguiente
          </Button>
        </div>
      )}
    </>
  );
}

/**
 * Componente para ver y calificar las respuestas de los estudiantes en una actividad.
 *
 * @param {Object} props - Las propiedades del componente.
 * @param {string} props.activityId - El ID de la actividad para la cual se están viendo las respuestas.
 * @returns {JSX.Element} El componente de React.
 */
export default function VerRespuestasArchivos({
  activityId,
}: {
  activityId: string;
}) {
  const [respuestas, setRespuestas] = useState<
    Record<string, RespuestaArchivo>
  >({});
  const [loading, setLoading] = useState(true);
  const [grades, setGrades] = useState<Record<string, string>>({});
  const [comments, setComments] = useState<Record<string, string>>({});
  const [searchFilter, setSearchFilter] = useState('');
  // Respuesta abierta en el modal "Ver y calificar".
  const [viendo, setViendo] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  /**
   * Función para obtener las respuestas de los estudiantes desde la API.
   */
  const fetchRespuestas = useCallback(
    async (silent = false) => {
      try {
        if (!silent) setLoading(true);
        const response = await fetch(
          `/api/educadores/respuestas-archivos/${activityId}`
        );
        if (!response.ok) throw new Error('Error al obtener respuestas');
        const data = (await response.json()) as {
          respuestas: Record<string, RespuestaArchivo>;
        };

        setRespuestas(data.respuestas);

        setGrades((prev) => {
          const updated = { ...prev };
          Object.entries(data.respuestas).forEach(([key, respuesta]) => {
            if (!(key in updated)) {
              updated[key] =
                respuesta.grade !== null ? respuesta.grade.toString() : '';
            }
          });
          return updated;
        });

        setComments((prev) => {
          const updated = { ...prev };
          Object.entries(data.respuestas).forEach(([key, respuesta]) => {
            if (!(key in updated)) {
              updated[key] = respuesta.comment ?? '';
            }
          });
          return updated;
        });
      } catch (error) {
        if (!silent) {
          console.error('Error al cargar respuestas:', error);
          toast('Error', {
            description: 'No se pudieron cargar las respuestas',
          });
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [activityId]
  );

  useEffect(() => {
    void fetchRespuestas();
  }, [fetchRespuestas]);

  /**
   * Función para calificar una respuesta de un estudiante.
   *
   * @param {string} userId - El ID del usuario.
   * @param {string} questionId - El ID de la pregunta.
   * @param {number} grade - La calificación asignada.
   * @param {string} submissionKey - La clave de la respuesta.
   */
  const calificarRespuesta = async (
    userId: string,
    questionId: string,
    grade: number,
    submissionKey: string
  ) => {
    try {
      const response = await fetch('/api/educadores/calificar-archivo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          activityId,
          questionId,
          userId,
          grade,
          comment: comments[submissionKey] ?? '', // ✅ Enviar comentario
          submissionKey,
        }),
      });

      const data = (await response.json()) as {
        success: boolean;
        data: RespuestaArchivo;
      };

      if (!response.ok) {
        throw new Error('Error al calificar');
      }

      if (!data.success) {
        throw new Error('La calificación no se guardó correctamente');
      }

      // Actualizar el estado local inmediatamente
      setRespuestas((prev) => ({
        ...prev,
        [submissionKey]: {
          ...prev[submissionKey],
          grade: parseFloat(data.data.grade?.toString() ?? '0'),
          status: 'calificado',
        },
      }));

      setGrades((prev) => ({
        ...prev,
        [submissionKey]: grade.toString(),
      }));

      toast('Éxito', {
        description: 'Calificación guardada correctamente',
      });
    } catch (error) {
      console.error('Error detallado al calificar:', error);
      toast('Error', {
        description:
          error instanceof Error ? error.message : 'Error al calificar',
      });
      throw error;
    }
  };

  /**
   * Función para manejar el cambio de calificación en el input.
   *
   * @param {string} key - La clave de la respuesta.
   * @param {string} value - El valor de la calificación.
   */
  const handleGradeChange = (key: string, value: string) => {
    // Permitir cualquier entrada para mejor UX en móvil
    setGrades((prev) => ({ ...prev, [key]: value }));
  };

  const handleCommentChange = (key: string, value: string) => {
    setComments((prev) => ({ ...prev, [key]: value }));
  };

  /**
   * Función para enviar la calificación de una respuesta.
   *
   * @param {string} key - La clave de la respuesta.
   */
  const handleSubmitGrade = async (key: string): Promise<boolean> => {
    const grade = Number(grades[key]);
    if ((grades[key] ?? '').trim() !== '' && grade >= 0 && grade <= 5) {
      try {
        const keyParts = key.split(':');
        const questionId = keyParts[2];
        const userIdReal = keyParts[3]; // 🆕 extraído del submissionKey

        console.log('🔍 handleSubmitGrade', {
          key,
          questionId,
          userIdReal,
          grade,
        });

        await calificarRespuesta(
          userIdReal, // ✅ aquí enviamos el userId correcto
          questionId,
          grade,
          key
        );
        return true;
      } catch (error) {
        console.error('Error en handleSubmitGrade:', error);
        await fetchRespuestas();
        toast('Error', {
          description:
            'No se pudo guardar la calificación. Intentando recargar los datos.',
        });
        return false;
      }
    } else {
      toast('Error', {
        description: 'La calificación debe estar entre 0 y 5',
      });
      return false;
    }
  };

  const calificarDesdeModal = async (key: string) => {
    setGuardando(true);
    try {
      if (await handleSubmitGrade(key)) setViendo(null);
    } finally {
      setGuardando(false);
    }
  };

  /**
   * Función para descargar el archivo de una respuesta.
   *
   * @param {string} key - La clave de la respuesta.
   */
  const descargarArchivo = (key: string) => {
    const respuesta = respuestas[key];
    if (!respuesta?.fileContent) {
      toast('Error', {
        description: 'No se encontró el archivo para esta respuesta.',
      });
      return;
    }
    // La ruta responde con Content-Disposition: attachment, así que el
    // navegador descarga sin salir de la página.
    window.location.href = urlArchivo(respuesta, 'descargar');
  };

  if (loading) return <div>Cargando respuestas...</div>;

  const entries = Object.entries(respuestas).filter(([, r]) => {
    if (!searchFilter.trim()) return true;
    const term = searchFilter.toLowerCase();
    const name = (r.userName ?? '').toLowerCase();
    const id = (r.userId ?? '').toLowerCase();
    return name.includes(term) || id.includes(term);
  });
  const pendientes = entries.filter(([, r]) => !r.grade || r.grade <= 0);
  const calificadas = entries.filter(
    ([, r]) => r.grade !== null && r.grade > 0
  );

  const renderCard = ([key, respuesta]: [string, RespuestaArchivo]) => (
    <Card
      key={key}
      className="
        group/card overflow-hidden rounded-2xl border border-slate-700/50
        bg-gradient-to-br from-slate-800/80 to-slate-900/80 shadow-md
        backdrop-blur-sm transition-all duration-300
        hover:-translate-y-0.5 hover:border-cyan-500/30
        hover:shadow-[0_8px_30px_rgba(0,200,255,0.08)]
      "
    >
      <CardContent className="space-y-4 p-5">
        {/* Header: nombre + badge */}
        <div
          className="
            flex flex-col gap-3
            sm:flex-row sm:items-start sm:justify-between
          "
        >
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-base font-semibold text-white">
              {respuesta.userName && respuesta.userName !== 'user'
                ? respuesta.userName
                : `ID: ${respuesta.userId}`}
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              {new Date(respuesta.submittedAt).toLocaleString()}
            </p>
          </div>
          <span
            className={`
              shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold
              ${
                respuesta.grade !== null && respuesta.grade > 0
                  ? 'bg-green-500/20 text-green-400'
                  : 'bg-yellow-500/20 text-yellow-400'
              }
            `}
          >
            {respuesta.grade !== null && respuesta.grade > 0
              ? `${respuesta.grade}/5`
              : 'Pendiente'}
          </span>
        </div>

        {/* Archivo o URL */}
        <div
          className="
            rounded-lg border border-slate-700/40 bg-slate-800/60 px-3 py-2
          "
        >
          {/* Al pulsar el archivo o el enlace se abre el modal de calificar. */}
          <button
            type="button"
            onClick={() => setViendo(key)}
            title="Ver y calificar"
            className="block w-full truncate text-left text-sm"
          >
            <span className="text-slate-400">
              {esEnlace(respuesta) ? 'URL: ' : 'Archivo: '}
            </span>
            <span
              className="
                font-medium text-blue-400 underline decoration-blue-400/30
                underline-offset-2
                hover:text-blue-300 hover:decoration-blue-300
              "
            >
              {esEnlace(respuesta) ? respuesta.fileContent : respuesta.fileName}
            </span>
          </button>
        </div>

        {/* Comentario del docente */}
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-400">
            Comentario para el estudiante
          </label>
          <textarea
            rows={2}
            className="
              w-full resize-none rounded-lg border border-slate-700/40
              bg-slate-800/60 px-3 py-2 text-sm text-white shadow-sm
              transition-colors
              placeholder:text-slate-500
              focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/30
              focus:outline-none
            "
            value={comments[key] ?? ''}
            onChange={(e) => handleCommentChange(key, e.target.value)}
            placeholder="Escribe un comentario..."
          />
        </div>
        {respuesta.comment && (
          <p className="text-xs text-slate-400">
            Guardado: <i className="text-slate-300">{respuesta.comment}</i>
          </p>
        )}

        {/* Calificación + acciones en fila compacta */}
        <div
          className="
            flex flex-col gap-2
            md:flex-row md:flex-wrap md:items-end
          "
        >
          <div className="flex-1">
            <label className="mb-1 block text-xs font-medium text-slate-400">
              Nota (0-5)
            </label>
            <Input
              type="text"
              inputMode="decimal"
              placeholder="0-5"
              className="
                h-9 w-full rounded-lg border-slate-700/40 bg-slate-800/60
                text-center text-sm text-white
                placeholder:text-slate-500
              "
              value={grades[key] ?? ''}
              onChange={(e) => handleGradeChange(key, e.target.value)}
            />
          </div>
          <Button
            onClick={() => handleSubmitGrade(key)}
            className={`
              h-9 rounded-lg px-4 text-sm font-medium transition-all
              ${
                respuesta.status === 'calificado'
                  ? `
                    bg-blue-500 text-white
                    hover:bg-blue-600
                  `
                  : `
                    bg-green-500 text-white
                    hover:bg-green-600
                  `
              }
            `}
          >
            {respuesta.status === 'calificado' ? 'Actualizar' : 'Calificar'}
          </Button>
          <Button
            type="button"
            onClick={() => setViendo(key)}
            className="
              h-9 rounded-lg bg-cyan-600 px-4 text-sm text-white
              hover:bg-cyan-700
            "
          >
            Ver y calificar
          </Button>
          {esEnlace(respuesta) ? (
            <a
              href={respuesta.fileContent}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Button
                type="button"
                className="
                  h-9 rounded-lg bg-blue-600 px-4 text-sm text-white
                  hover:bg-blue-700
                "
              >
                Abrir
              </Button>
            </a>
          ) : (
            <Button
              onClick={() => descargarArchivo(key)}
              className="
                h-9 rounded-lg bg-slate-600 px-4 text-sm text-white
                hover:bg-slate-700
              "
            >
              Descargar
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );

  const abierta = viendo ? respuestas[viendo] : undefined;
  const vista = abierta ? tipoVista(abierta) : null;
  const srcVista =
    abierta && vista !== 'enlace' ? urlArchivo(abierta, 'ver') : '';

  return (
    <div>
      {viendo &&
        abierta &&
        createPortal(
          // En portal (body) para quedar sobre la barra y el menú del panel.
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Ver y calificar entrega"
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-sm sm:p-8"
            onClick={() => setViendo(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex h-[100dvh] w-full flex-col overflow-hidden bg-slate-900 shadow-2xl sm:h-[min(80dvh,720px)] sm:max-w-4xl sm:rounded-2xl sm:border sm:border-slate-700/60"
            >
              {/* Cabecera */}
              <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-700/60 px-4 py-3">
                <div className="min-w-0">
                  <h3 className="truncate text-base font-semibold text-white sm:text-lg">
                    {abierta.userName && abierta.userName !== 'user'
                      ? abierta.userName
                      : `ID: ${abierta.userId}`}
                  </h3>
                  <p className="truncate text-xs text-slate-400">
                    {new Date(abierta.submittedAt).toLocaleString()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setViendo(null)}
                  className="flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-800 text-2xl leading-none text-slate-300 hover:bg-slate-700 hover:text-white"
                  aria-label="Cerrar"
                >
                  ×
                </button>
              </div>

              {/* Vista previa + calificación: apiladas en celular, lado a
                  lado desde tablet. La vista previa siempre cabe completa. */}
              <div className="flex min-h-0 flex-1 flex-col overflow-y-auto md:flex-row md:overflow-hidden">
                <div className="relative h-[55dvh] shrink-0 bg-black/50 md:h-auto md:min-h-0 md:flex-1">
                  {vista === 'imagen' && (
                    <a
                      href={srcVista}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Abrir en tamaño completo"
                      className="absolute inset-2 flex items-center justify-center"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={srcVista}
                        alt={abierta.fileName}
                        className="size-full rounded-lg object-contain"
                      />
                    </a>
                  )}
                  {vista === 'pdf' && (
                    <iframe
                      src={srcVista}
                      title={abierta.fileName}
                      className="absolute inset-2 size-[calc(100%-1rem)] rounded-lg bg-white"
                    />
                  )}
                  {vista === 'video' && (
                    <video
                      src={srcVista}
                      controls
                      className="absolute inset-2 size-[calc(100%-1rem)] rounded-lg object-contain"
                    />
                  )}
                  {vista === 'audio' && (
                    <div className="absolute inset-0 flex items-center justify-center p-6">
                      <audio src={srcVista} controls className="w-full" />
                    </div>
                  )}
                  {vista === 'enlace' && (
                    <iframe
                      src={abierta.fileContent}
                      title="Enlace entregado"
                      className="absolute inset-2 size-[calc(100%-1rem)] rounded-lg bg-white"
                    />
                  )}
                  {vista === 'otro' && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
                      <p className="text-sm text-slate-300">
                        Este tipo de archivo no se puede mostrar aquí.
                      </p>
                      <Button
                        type="button"
                        onClick={() => descargarArchivo(viendo)}
                        className="h-10 rounded-lg bg-slate-600 px-4 text-sm text-white hover:bg-slate-700"
                      >
                        Descargar para revisarlo
                      </Button>
                    </div>
                  )}
                </div>

                {/* Panel compacto: todo cabe sin scroll. */}
                <div className="flex w-full shrink-0 flex-col gap-2.5 border-t border-slate-700/60 p-3 md:w-72 md:border-t-0 md:border-l">
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-xs text-slate-400">
                      {esEnlace(abierta) ? (
                        <a
                          href={abierta.fileContent}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={abierta.fileContent}
                          className="text-blue-400 underline underline-offset-2 hover:text-blue-300"
                        >
                          Abrir enlace en otra pestaña
                        </a>
                      ) : (
                        <span title={abierta.fileName}>{abierta.fileName}</span>
                      )}
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        abierta.grade !== null && abierta.grade > 0
                          ? 'bg-green-500/20 text-green-400'
                          : 'bg-yellow-500/20 text-yellow-400'
                      }`}
                    >
                      {abierta.grade !== null && abierta.grade > 0
                        ? `Actual: ${abierta.grade}/5`
                        : 'Pendiente'}
                    </span>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-300">
                      Nota (0-5)
                    </label>
                    <Input
                      type="text"
                      inputMode="decimal"
                      placeholder="0-5"
                      className="h-10 w-full rounded-lg border-slate-700/40 bg-slate-800/60 text-center text-lg font-semibold text-white placeholder:text-slate-500"
                      value={grades[viendo] ?? ''}
                      onChange={(e) =>
                        handleGradeChange(viendo, e.target.value)
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void calificarDesdeModal(viendo);
                      }}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-300">
                      Comentario para el estudiante
                    </label>
                    <textarea
                      rows={3}
                      className="w-full resize-none rounded-lg border border-slate-700/40 bg-slate-800/60 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/30 focus:outline-none"
                      value={comments[viendo] ?? ''}
                      onChange={(e) =>
                        handleCommentChange(viendo, e.target.value)
                      }
                      placeholder="Escribe un comentario..."
                    />
                  </div>

                  <div className="mt-auto flex gap-2">
                    <Button
                      type="button"
                      disabled={guardando}
                      onClick={() => void calificarDesdeModal(viendo)}
                      className="h-10 flex-1 rounded-lg bg-green-500 text-sm font-semibold text-white hover:bg-green-600"
                    >
                      {guardando
                        ? 'Guardando…'
                        : abierta.status === 'calificado'
                          ? 'Actualizar nota'
                          : 'Guardar nota'}
                    </Button>
                    {!esEnlace(abierta) && (
                      <Button
                        type="button"
                        onClick={() => descargarArchivo(viendo)}
                        className="h-10 rounded-lg bg-slate-700 px-3 text-sm text-white hover:bg-slate-600"
                      >
                        Descargar
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
      <h2 className="my-2 ml-4 text-xl font-semibold text-blue-600">
        Respuestas de los Estudiantes
      </h2>
      <div className="mb-3 px-2">
        <Input
          type="text"
          placeholder="Buscar por nombre de estudiante..."
          value={searchFilter}
          onChange={(e) => setSearchFilter(e.target.value)}
          className="
            h-9 max-w-sm rounded-lg border-slate-700/40 bg-slate-800/60 text-sm
            text-white
            placeholder:text-slate-500
          "
        />
      </div>
      <Tabs defaultValue="pendientes" className="px-2 pb-4">
        <TabsList className="mb-4">
          <TabsTrigger value="pendientes">
            Por Calificar ({pendientes.length})
          </TabsTrigger>
          <TabsTrigger value="calificadas">
            Calificadas ({calificadas.length})
          </TabsTrigger>
        </TabsList>
        <TabsContent value="pendientes">
          <PaginatedGrid
            items={pendientes}
            emptyMsg="No hay respuestas pendientes por calificar"
            renderItem={renderCard}
          />
        </TabsContent>
        <TabsContent value="calificadas">
          <PaginatedGrid
            items={calificadas}
            emptyMsg="No hay respuestas calificadas aún"
            renderItem={renderCard}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
