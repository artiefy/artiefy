'use client';

import { useState } from 'react';

import { useRouter } from 'next/navigation';

import { Loader2, Rocket } from 'lucide-react';
import { toast } from 'sonner';

// "Inscribirme" del aula del estudiante (como "Empezar Ahora" de Artiefy):
// cursos sin costo quedan matriculados al instante; con precio, se avisa que
// se paga con la academia.

export function BotonInscribirse({
  slug,
  courseId,
  programaId,
  precio,
  previa = false,
}: {
  slug: string;
  courseId?: number;
  programaId?: number;
  precio?: number | null;
  previa?: boolean;
}) {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);

  if (previa) {
    return (
      <p className="rounded-xl border border-foreground/10 bg-foreground/5 p-4 text-center text-sm text-muted-foreground">
        Vista previa: aquí el estudiante se inscribe.
      </p>
    );
  }
  if (courseId != null && precio != null && precio > 0) {
    return (
      <div className="space-y-2 text-center">
        <p className="text-2xl font-bold text-foreground">
          ${precio.toLocaleString('es-CO')}
        </p>
        <p className="rounded-xl border border-foreground/10 bg-foreground/5 p-4 text-sm text-muted-foreground">
          Este curso tiene costo. Comunícate con la academia para pagarlo y te
          matriculan.
        </p>
      </div>
    );
  }

  const inscribirse = async () => {
    setEnviando(true);
    try {
      const res = await fetch(`/api/academia/${slug}/aula/inscribirse`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(courseId != null ? { courseId } : { programaId }),
      });
      const j = (await res.json().catch(() => ({}))) as {
        error?: string;
        inscritos?: number;
        conCosto?: string[];
        conPrerrequisito?: string[];
      };
      if (!res.ok) throw new Error(j.error ?? 'No se pudo inscribir');
      if (programaId != null) {
        const avisos = [
          j.conCosto?.length &&
            `Con costo (págalos con la academia): ${j.conCosto.join(', ')}.`,
          j.conPrerrequisito?.length &&
            `Se habilitan al aprobar el curso anterior: ${j.conPrerrequisito.join(', ')}.`,
        ].filter(Boolean);
        toast.success(
          `Quedaste inscrito en ${j.inscritos ?? 0} curso(s) del programa.`,
          avisos.length ? { description: avisos.join(' ') } : undefined
        );
      } else {
        toast.success('¡Listo! Ya estás inscrito en el curso.');
      }
      router.refresh();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void inscribirse()}
      disabled={enviando}
      className="flex w-full items-center justify-center gap-2 rounded-full bg-primary py-3 font-semibold text-[var(--ac-primario-texto)] transition hover:opacity-90 disabled:opacity-50"
    >
      {enviando ? (
        <Loader2 className="size-4 animate-spin" />
      ) : (
        <Rocket className="size-4" />
      )}
      {programaId != null ? 'Inscribirme al programa' : 'Inscribirme gratis'}
    </button>
  );
}
