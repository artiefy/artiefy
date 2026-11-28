import { and, asc, eq, inArray } from 'drizzle-orm';

import { env } from '~/env';
import { db } from '~/server/db';
import {
  academyActivities,
  academyActivitySubmissions,
  academyLessons,
} from '~/server/db/schema';

import { type Academia, ErrorAcademia } from './academias';
import { miAprendizaje } from './aula';

import 'server-only';

// Asistente de IA del aula del estudiante de una academia (como el chatbot de
// Artiefy): responde con el contexto de SUS cursos en la academia (clases,
// actividades pendientes, avance) y del curso que está viendo.

export interface MensajeChat {
  role: 'user' | 'assistant';
  content: string;
}

async function contexto(
  academia: Academia,
  userId: string,
  previa: boolean,
  courseId: number | null
) {
  const { courses } = await miAprendizaje(academia.id, userId, previa);
  const ids = courses.map((c) => c.id);
  const [lecciones, actividades] = ids.length
    ? await Promise.all([
        db
          .select({
            id: academyLessons.id,
            courseId: academyLessons.courseId,
            title: academyLessons.title,
            description: academyLessons.description,
          })
          .from(academyLessons)
          .where(inArray(academyLessons.courseId, ids))
          .orderBy(asc(academyLessons.orden), asc(academyLessons.id))
          .catch(() => []),
        db
          .select({
            id: academyActivities.id,
            title: academyActivities.title,
            fechaLimite: academyActivities.fechaLimite,
            courseId: academyLessons.courseId,
            entregada: academyActivitySubmissions.id,
          })
          .from(academyActivities)
          .innerJoin(
            academyLessons,
            eq(academyLessons.id, academyActivities.lessonId)
          )
          .leftJoin(
            academyActivitySubmissions,
            and(
              eq(academyActivitySubmissions.activityId, academyActivities.id),
              eq(academyActivitySubmissions.userId, userId)
            )
          )
          .where(inArray(academyLessons.courseId, ids))
          .catch(() => []),
      ])
    : [[], []];

  const bloques = courses.map((c) => {
    const actual = c.id === courseId;
    const clases = lecciones
      .filter((l) => l.courseId === c.id)
      .map(
        (l, i) =>
          `  ${i + 1}. ${l.title}${
            actual && l.description ? `: ${l.description.slice(0, 300)}` : ''
          }`
      )
      .join('\n');
    const pendientes = actividades
      .filter((a) => a.courseId === c.id && !a.entregada)
      .map(
        (a) =>
          `  - ${a.title}${
            a.fechaLimite
              ? ` (hasta ${a.fechaLimite.toLocaleDateString('es-CO', { timeZone: 'America/Bogota' })})`
              : ''
          }`
      )
      .join('\n');
    return [
      `Curso${actual ? ' (el que está viendo ahora)' : ''}: ${c.title}`,
      `Educador: ${c.instructorName}. Avance: ${c.progress}%.`,
      c.continueLessonTitle
        ? `Siguiente clase: ${c.continueLessonTitle}.`
        : 'Todas las clases completadas.',
      clases ? `Clases:\n${clases}` : '',
      pendientes ? `Actividades pendientes de entregar:\n${pendientes}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  });
  return bloques.join('\n\n') || 'Aún no está matriculado en ningún curso.';
}

export async function responderAsistente(
  academia: Academia,
  userId: string,
  nombre: string,
  previa: boolean,
  courseId: number | null,
  mensajes: MensajeChat[]
): Promise<string> {
  const historial = mensajes
    .filter(
      (m) =>
        (m.role === 'user' || m.role === 'assistant') &&
        typeof m.content === 'string' &&
        m.content.trim()
    )
    .slice(-10)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));
  if (historial.at(-1)?.role !== 'user') {
    throw new ErrorAcademia('Escribe tu pregunta.');
  }

  const sistema = [
    `Eres el asistente de estudio de ${academia.nombre}. Hablas en español,`,
    'con un tono cercano y claro, y respuestas breves (máximo 6 líneas salvo',
    'que te pidan más detalle). Ayudas al estudiante a entender los temas de',
    'sus cursos, a organizar su estudio y a saber qué sigue. No inventes',
    'clases, fechas ni notas: usa solo el contexto. Si algo no está en el',
    'contexto, dilo y sugiere preguntarle al educador. No hagas las',
    'actividades por el estudiante: guíalo para que las resuelva.',
    `El estudiante se llama ${nombre}.`,
    '',
    'Contexto de sus cursos en la academia:',
    await contexto(academia, userId, previa, courseId),
  ].join('\n');

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      // Misma clave que el chatbot de Artiefy (openai-assistant).
      Authorization: `Bearer ${env.OPENAI_ASSISTANT_API_KEY ?? env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      temperature: 0.5,
      max_tokens: 600,
      messages: [{ role: 'system', content: sistema }, ...historial],
    }),
  });
  if (!res.ok) {
    console.error('[ACADEMIAS] asistente:', res.status, await res.text());
    throw new ErrorAcademia(
      'El asistente no está disponible en este momento. Intenta más tarde.',
      502
    );
  }
  const j = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  return (
    j.choices?.[0]?.message?.content?.trim() ??
    'No pude generar una respuesta. Intenta de nuevo.'
  );
}
