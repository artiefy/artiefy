import { and, asc, eq, inArray } from 'drizzle-orm';
import JSZip from 'jszip';

import { db } from '~/server/db';
import {
  academyActivities,
  academyActivityGrades,
  academyCourses,
  academyEnrollments,
  academyEstudianteDatos,
  academyGrupoAsistencia,
  academyGrupoEstudiantes,
  academyGrupos,
  academyGrupoSesiones,
  academyLessons,
  academyPagos,
  academyProgramaCursos,
  academyProgramas,
  academyUsers,
} from '~/server/db/schema';

import { type Academia } from './academias';
import { reporteCartera } from './reporte-cartera';

import 'server-only';

// Exportación completa de una academia (requisito 7.7 y 5.9): un ZIP con un
// CSV por tema. Sirve para respaldo, para llevarse los datos y para
// importarlos en otra academia (estudiantes.csv usa los mismos encabezados
// que acepta Gestión de Estudiantes › Importar).

type Celda = string | number | boolean | null | undefined | Date;

/** CSV con BOM (Excel lo abre con tildes) y comillas donde hace falta. */
function csv(encabezados: string[], filas: Celda[][]): string {
  const celda = (v: Celda) => {
    if (v == null) return '';
    const t =
      v instanceof Date
        ? v.toISOString()
        : typeof v === 'string'
          ? v
          : String(v);
    return /[",\n\r;]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return (
    '﻿' +
    [encabezados, ...filas].map((f) => f.map(celda).join(',')).join('\r\n')
  );
}

// Tablas opcionales (su SQL puede no estar ejecutado): vacías si fallan.
const opcional = <T>(p: Promise<T[]>): Promise<T[]> => p.catch(() => []);

export async function exportarAcademia(academia: Academia): Promise<Buffer> {
  const academyId = academia.id;

  const [usuarios, datos, cursos, matriculas, programas, programaCursos] =
    await Promise.all([
      db
        .select()
        .from(academyUsers)
        .where(eq(academyUsers.academyId, academyId))
        .orderBy(asc(academyUsers.name)),
      opcional(
        db
          .select()
          .from(academyEstudianteDatos)
          .where(eq(academyEstudianteDatos.academyId, academyId))
      ),
      db
        .select({ id: academyCourses.id, title: academyCourses.title })
        .from(academyCourses)
        .where(eq(academyCourses.academyId, academyId)),
      opcional(
        db
          .select()
          .from(academyEnrollments)
          .where(eq(academyEnrollments.academyId, academyId))
      ),
      opcional(
        db
          .select()
          .from(academyProgramas)
          .where(eq(academyProgramas.academyId, academyId))
      ),
      opcional(
        db
          .select({
            programaId: academyProgramaCursos.programaId,
            courseId: academyProgramaCursos.courseId,
            orden: academyProgramaCursos.orden,
            horas: academyProgramaCursos.horas,
          })
          .from(academyProgramaCursos)
          .innerJoin(
            academyProgramas,
            eq(academyProgramas.id, academyProgramaCursos.programaId)
          )
          .where(eq(academyProgramas.academyId, academyId))
      ),
    ]);

  const [grupos, sesiones, pagos, actividades, cartera] = await Promise.all([
    opcional(
      db
        .select()
        .from(academyGrupos)
        .where(eq(academyGrupos.academyId, academyId))
    ),
    opcional(
      db
        .select()
        .from(academyGrupoSesiones)
        .where(eq(academyGrupoSesiones.academyId, academyId))
    ),
    opcional(
      db
        .select()
        .from(academyPagos)
        .where(eq(academyPagos.academyId, academyId))
        .orderBy(asc(academyPagos.fecha))
    ),
    opcional(
      db
        .select({
          id: academyActivities.id,
          title: academyActivities.title,
          porcentaje: academyActivities.porcentaje,
          courseId: academyLessons.courseId,
        })
        .from(academyActivities)
        .innerJoin(
          academyLessons,
          eq(academyLessons.id, academyActivities.lessonId)
        )
        .where(eq(academyActivities.academyId, academyId))
    ),
    reporteCartera(academyId).catch(() => []),
  ]);

  const grupoIds = grupos.map((g) => g.id);
  const sesionIds = sesiones.map((s) => s.id);
  const [miembros, asistencia, notas] = await Promise.all([
    grupoIds.length
      ? opcional(
          db
            .select()
            .from(academyGrupoEstudiantes)
            .where(inArray(academyGrupoEstudiantes.grupoId, grupoIds))
        )
      : Promise.resolve([]),
    sesionIds.length
      ? opcional(
          db
            .select()
            .from(academyGrupoAsistencia)
            .where(inArray(academyGrupoAsistencia.sesionId, sesionIds))
        )
      : Promise.resolve([]),
    opcional(
      db
        .select()
        .from(academyActivityGrades)
        .where(and(eq(academyActivityGrades.academyId, academyId)))
    ),
  ]);

  const usuarioDe = new Map(usuarios.map((u) => [u.userId, u]));
  const correo = (userId: string) => usuarioDe.get(userId)?.email ?? userId;
  const cursoDe = new Map(cursos.map((c) => [c.id, c.title]));
  const grupoDe = new Map(grupos.map((g) => [g.id, g]));
  const sesionDe = new Map(sesiones.map((s) => [s.id, s]));
  const actividadDe = new Map(actividades.map((a) => [a.id, a]));

  // Estudiantes y cuentas: columnas fijas + todos los datos de la hoja.
  const datosDe = new Map(
    datos.map((d) => [d.userId, (d.datos ?? {}) as Record<string, string>])
  );
  const clavesDatos = [
    ...new Set(datos.flatMap((d) => Object.keys(d.datos ?? {}))),
  ].sort();

  const zip = new JSZip();
  zip.file(
    'estudiantes.csv',
    csv(
      ['nombre', 'correo', 'rol', 'activo', 'creado', ...clavesDatos],
      usuarios.map((u) => [
        u.name,
        u.email,
        u.role,
        u.activo,
        u.createdAt,
        ...clavesDatos.map((k) => datosDe.get(u.userId)?.[k] ?? ''),
      ])
    )
  );
  zip.file(
    'matriculas.csv',
    csv(
      ['correo', 'curso', 'completado', 'fecha'],
      matriculas.map((m) => [
        correo(m.userId),
        cursoDe.get(m.courseId) ?? m.courseId,
        m.completed,
        m.enrolledAt,
      ])
    )
  );
  zip.file(
    'programas.csv',
    csv(
      [
        'programa',
        'nombre_certificado',
        'tipo',
        'horas',
        'registro_etdh',
        'tipo_certificado',
        'estado',
        'curso',
        'orden',
        'horas_curso',
      ],
      programaCursos.length
        ? programaCursos.map((pc) => {
            const p = programas.find((x) => x.id === pc.programaId);
            return [
              p?.title,
              p?.nombreCertificado,
              p?.tipo,
              p?.horas,
              p?.registroEtdh,
              p?.tipoCertificado,
              p?.estado,
              cursoDe.get(pc.courseId),
              pc.orden + 1,
              pc.horas,
            ];
          })
        : programas.map((p) => [
            p.title,
            p.nombreCertificado,
            p.tipo,
            p.horas,
            p.registroEtdh,
            p.tipoCertificado,
            p.estado,
          ])
    )
  );
  zip.file(
    'grupos.csv',
    csv(
      [
        'grupo',
        'curso',
        'educador',
        'modalidad',
        'horario',
        'lugar',
        'cupo',
        'inicio',
        'fin',
        'estudiante',
      ],
      miembros.map((m) => {
        const g = grupoDe.get(m.grupoId);
        return [
          g?.nombre,
          g?.courseId ? cursoDe.get(g.courseId) : '',
          g?.educadorId ? correo(g.educadorId) : '',
          g?.modalidad,
          g?.horario,
          g?.lugar,
          g?.cupo,
          g?.fechaInicio,
          g?.fechaFin,
          correo(m.userId),
        ];
      })
    )
  );
  zip.file(
    'asistencia.csv',
    csv(
      ['grupo', 'fecha', 'sesion', 'correo', 'estado'],
      asistencia.map((a) => {
        const s = sesionDe.get(a.sesionId);
        return [
          s ? grupoDe.get(s.grupoId)?.nombre : '',
          s?.fecha,
          s?.titulo,
          correo(a.userId),
          a.estado,
        ];
      })
    )
  );
  zip.file(
    'notas.csv',
    csv(
      ['curso', 'actividad', 'porcentaje', 'correo', 'nota', 'comentario'],
      notas.map((n) => {
        const a = actividadDe.get(n.activityId);
        return [
          a ? cursoDe.get(a.courseId) : '',
          a?.title,
          a?.porcentaje,
          correo(n.userId),
          n.nota,
          n.comentario,
        ];
      })
    )
  );
  zip.file(
    'pagos.csv',
    csv(
      [
        'correo',
        'concepto',
        'monto',
        'fecha',
        'metodo',
        'estado',
        'registrado',
      ],
      pagos.map((p) => [
        correo(p.userId),
        p.concepto,
        p.monto,
        p.fecha,
        p.metodo,
        p.estado,
        p.createdAt,
      ])
    )
  );
  zip.file(
    'cartera.csv',
    csv(
      [
        'estudiante',
        'correo',
        'documento',
        'programa',
        'valor_programa',
        'pagado',
        'saldo',
        'vencido',
        'dias_mora',
        'estado',
        'proximo_vencimiento',
      ],
      cartera.map((c) => [
        c.nombre,
        c.email,
        c.documento,
        c.programa,
        c.valorPrograma,
        c.pagado,
        c.saldo,
        c.vencido,
        c.diasMora,
        c.estado,
        c.proximoVencimiento,
      ])
    )
  );
  zip.file(
    'LEEME.txt',
    [
      `Exportación de ${academia.nombre} (${academia.slug}.artiefy.com)`,
      `Fecha: ${new Date().toISOString()}`,
      '',
      'estudiantes.csv: todas las cuentas con los datos de la hoja de estudiantes.',
      '  Se puede volver a cargar en Gestión de Estudiantes › Importar.',
      'matriculas.csv, programas.csv, grupos.csv, asistencia.csv, notas.csv,',
      'pagos.csv y cartera.csv: un registro por fila.',
    ].join('\r\n')
  );

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
