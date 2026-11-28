'use client';

import { useEffect, useRef, useState } from 'react';

import { usePathname } from 'next/navigation';

import { Bot, Loader2, Send, Sparkles, X } from 'lucide-react';

import { useMarca } from '~/components/marca/MarcaProvider';
import { cn } from '~/lib/utils';

// Asistente de IA del aula del estudiante de una academia (como el chatbot
// de Artiefy): botón flotante abajo a la derecha y ventana de chat. Conoce
// los cursos del estudiante y el curso que está viendo.

interface Mensaje {
  role: 'user' | 'assistant';
  content: string;
}

/** Otras partes del aula (el buscador del inicio) le hacen preguntas. */
export const EVENTO_PREGUNTA = 'aula-asistente-pregunta';

const SUGERENCIAS = [
  '¿Qué me falta por entregar?',
  '¿Qué clase sigue?',
  'Explícame el tema de la clase actual',
];

export function AsistenteAula({ slug }: { slug: string }) {
  const marca = useMarca();
  const pathname = usePathname();
  const [abierto, setAbierto] = useState(false);
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [texto, setTexto] = useState('');
  const [pensando, setPensando] = useState(false);
  const fin = useRef<HTMLDivElement>(null);
  const courseId = /\/dashboard\/student\/cursos\/(\d+)/.exec(pathname)?.[1];

  useEffect(() => {
    fin.current?.scrollIntoView({ behavior: 'smooth' });
  }, [mensajes, pensando]);

  // Pregunta que llega del buscador del inicio: abre el chat y la envía.
  const enviarRef = useRef<(p: string) => Promise<void>>(async () => {});
  useEffect(() => {
    const alPreguntar = (e: Event) => {
      setAbierto(true);
      void enviarRef.current((e as CustomEvent<string>).detail);
    };
    window.addEventListener(EVENTO_PREGUNTA, alPreguntar);
    return () => window.removeEventListener(EVENTO_PREGUNTA, alPreguntar);
  }, []);

  const enviar = async (pregunta: string) => {
    const limpio = pregunta.trim();
    if (!limpio || pensando) return;
    const historial: Mensaje[] = [
      ...mensajes,
      { role: 'user', content: limpio },
    ];
    setMensajes(historial);
    setTexto('');
    setPensando(true);
    try {
      const res = await fetch(`/api/academia/${slug}/aula/asistente`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mensajes: historial, courseId }),
      });
      const j = (await res.json().catch(() => ({}))) as {
        respuesta?: string;
        error?: string;
      };
      setMensajes([
        ...historial,
        {
          role: 'assistant',
          content:
            j.respuesta ?? j.error ?? 'No pude responder. Intenta de nuevo.',
        },
      ]);
    } catch {
      setMensajes([
        ...historial,
        {
          role: 'assistant',
          content: 'No hay conexión con el asistente. Intenta de nuevo.',
        },
      ]);
    } finally {
      setPensando(false);
    }
  };

  useEffect(() => {
    enviarRef.current = enviar;
  });

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto((a) => !a)}
        aria-label={abierto ? 'Cerrar asistente' : 'Abrir asistente'}
        className="fixed right-5 bottom-5 z-50 flex size-14 items-center justify-center rounded-full bg-primary text-[var(--ac-primario-texto)] shadow-[0_0_25px_color-mix(in_srgb,var(--ac-primario)_55%,transparent)] transition-transform hover:scale-110"
      >
        {abierto ? <X className="size-6" /> : <Bot className="size-7" />}
      </button>

      {abierto && (
        <div className="fixed right-5 bottom-24 z-50 flex h-[min(560px,75dvh)] w-[min(380px,calc(100vw-2.5rem))] flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-2xl">
          <div className="flex items-center gap-3 border-b border-border bg-primary/10 px-4 py-3">
            <span className="flex size-9 items-center justify-center rounded-full bg-primary text-[var(--ac-primario-texto)]">
              <Sparkles className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">
                Asistente de {marca.nombre}
              </p>
              <p className="text-xs text-muted-foreground">
                Te ayuda con tus cursos
              </p>
            </div>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {mensajes.length === 0 && (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  ¡Hola! Pregúntame sobre tus clases, lo que tienes pendiente o
                  un tema que no entiendas.
                </p>
                <div className="flex flex-wrap gap-2">
                  {SUGERENCIAS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => void enviar(s)}
                      className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary hover:bg-primary/20"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {mensajes.map((m, i) => (
              <div
                key={i}
                className={cn(
                  'max-w-[85%] rounded-2xl px-3 py-2 text-sm whitespace-pre-line',
                  m.role === 'user'
                    ? 'ml-auto bg-primary text-[var(--ac-primario-texto)]'
                    : 'bg-card text-foreground'
                )}
              >
                {m.content}
              </div>
            ))}
            {pensando && (
              <div className="inline-flex items-center gap-2 rounded-2xl bg-card px-3 py-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Pensando…
              </div>
            )}
            <div ref={fin} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void enviar(texto);
            }}
            className="flex gap-2 border-t border-border p-3"
          >
            <input
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Escribe tu pregunta…"
              maxLength={2000}
              className="h-10 min-w-0 flex-1 rounded-full border border-border bg-card px-4 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
            />
            <button
              type="submit"
              disabled={!texto.trim() || pensando}
              aria-label="Enviar"
              className="flex size-10 items-center justify-center rounded-full bg-primary text-[var(--ac-primario-texto)] disabled:opacity-40"
            >
              <Send className="size-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
