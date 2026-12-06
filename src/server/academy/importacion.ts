import { and, eq, inArray, sql } from 'drizzle-orm';

import { db } from '~/server/db';
import {
  academyCourses,
  academyEstudianteDatos,
  type AcademyRole,
  academyUsers,
} from '~/server/db/schema';

import { type Academia } from './academias';
import { matricularEstudiantes } from './estudiantes';
import { agregarUsuario } from './usuarios';

import 'server-only';

// Importación masiva de estudiantes y educadores a una academia desde un CSV
// o Excel (Gestión de Estudiantes › Importar). Dos pasos:
//  1. validar: revisa TODAS las filas del archivo (correo, nombre, rol,
//     documento, cursos, duplicados dentro del archivo y contra la academia)
//     sin escribir nada.
//  2. importar: crea o vincula las cuentas válidas por tandas, guarda sus
//     datos (teléfono, documento, …) y las matricula en los cursos.

export const MAX_FILAS_VALIDAR = 3000;
export const MAX_FILAS_IMPORTAR = 20;

const TIPOS_DOCUMENTO = ['CC', 'TI', 'CE', 'PA', 'PPT', 'NIT'];

// Columnas de la hoja de estudiantes que se pueden traer en el archivo (las
// mismas claves que usa Gestión de Estudiantes en academy_estudiante_datos).
const CAMPOS_DATOS = [
  'telefono',
  'tipo_documento',
  'numero_documento',
  'estado',
  'fecha_compra',
  'fin_suscripcion',
  'cartera',
  'origen',
  'programa_texto',
  'fecha_inicio',
  'comercial',
  'sede',
  'horario',
  'fecha_nacimiento',
  'direccion',
  'pais',
  'ciudad',
  'nivel_educacion',
  'modalidad',
  'acudiente',
  'acudiente_nombre',
  'acudiente_contacto',
  'acudiente_email',
  'pago_inscripcion',
  'pago_cuota1',
  'numero_cuotas',
] as const;

// Otros nombres de encabezado que se aceptan para cada campo.
const ALIAS: Record<string, string> = {
  email: 'correo',
  correo_electronico: 'correo',
  e_mail: 'correo',
  nombre_completo: 'nombre',
  nombres_y_apellidos: 'nombre',
  celular: 'telefono',
  telefono_celular: 'telefono',
  movil: 'telefono',
  whatsapp: 'telefono',
  tipo_de_documento: 'tipo_documento',
  tipo_doc: 'tipo_documento',
  documento: 'numero_documento',
  numero_de_documento: 'numero_documento',
  n_documento: 'numero_documento',
  no_documento: 'numero_documento',
  cedula: 'numero_documento',
  identificacion: 'numero_documento',
  curso: 'cursos',
  programa: 'programa_texto',
  fecha_de_nacimiento: 'fecha_nacimiento',
  nivel_de_educacion: 'nivel_educacion',
  rol_en_la_academia: 'rol',
};

const normalizarEncabezado = (h: string) => {
  const base = h
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[°º.]/g, '')
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return ALIAS[base] ?? base;
};

const ROLES: Record<string, AcademyRole> = {
  estudiante: 'estudiante',
  alumno: 'estudiante',
  builder: 'estudiante',
  educador: 'educador',
  docente: 'educador',
  profesor: 'educador',
};

// "Cédula de ciudadanía", "c.c.", "Tarjeta de identidad"… → CC, TI…
function tipoDocumento(valor: string): string {
  const t = valor
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
  if (/^(cc|cedula|cedulaciudadania|cedulade(ciudadania)?)$/.test(t))
    return 'CC';
  if (/^(ti|tarjeta|tarjetadeidentidad|tarjetaidentidad)$/.test(t)) return 'TI';
  if (/^(ce|cedulaextranjeria|ceduladeextranjeria)$/.test(t)) return 'CE';
  if (/^(pa|pasaporte)$/.test(t)) return 'PA';
  if (/^(ppt|permisoporproteccion\w*)$/.test(t)) return 'PPT';
  if (t === 'nit') return 'NIT';
  return valor.toUpperCase();
}

const CORREO_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface FilaImportada {
  fila: number;
  correo: string;
  nombre: string;
  rol: AcademyRole | null;
  datos: Record<string, string>;
  cursos: string[];
  courseIds: number[];
  // nuevo: se crea o vincula; existe: ya está en la academia (se actualizan
  // sus datos); error: no se importa.
  estado: 'nuevo' | 'existe' | 'error';
  motivos: string[];
}

/** Pasa las filas crudas del archivo a campos conocidos. */
function leerFila(
  cruda: Record<string, unknown>,
  numero: number
): FilaImportada {
  const campos: Record<string, string> = {};
  for (const [h, v] of Object.entries(cruda)) {
    const clave = normalizarEncabezado(h);
    const valor = String(v ?? '').trim();
    if (clave && valor && !(clave in campos)) campos[clave] = valor;
  }

  const nombre = (
    campos.nombre ??
    [campos.nombres, campos.apellidos].filter(Boolean).join(' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
  const correo = (campos.correo ?? '').toLowerCase();
  const rolTexto = (campos.rol ?? 'estudiante')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
  const rol = ROLES[rolTexto] ?? null;

  const datos: Record<string, string> = {};
  for (const clave of CAMPOS_DATOS) {
    const v = campos[clave];
    if (v) datos[clave] = v.slice(0, 500);
  }
  if (datos.tipo_documento) {
    datos.tipo_documento = tipoDocumento(datos.tipo_documento);
  }
  if (datos.numero_documento) {
    datos.numero_documento = datos.numero_documento.replace(/[\s.]/g, '');
  }

  const cursos = (campos.cursos ?? '')
    .split(/[;|]/)
    .map((c) => c.trim())
    .filter(Boolean);

  const motivos: string[] = [];
  if (!correo) motivos.push('Falta el correo');
  else if (!CORREO_RE.test(correo)) motivos.push('Correo inválido');
  if (!nombre) motivos.push('Falta el nombre');
  if (!rol) motivos.push('Rol inválido (usa estudiante o educador)');
  if (datos.tipo_documento && !TIPOS_DOCUMENTO.includes(datos.tipo_documento)) {
    motivos.push(`Tipo de documento debe ser ${TIPOS_DOCUMENTO.join(', ')}`);
  }
  if (cursos.length > 0 && rol === 'educador') {
    motivos.push('Solo se matricula en cursos a estudiantes');
  }

  return {
    fila: numero,
    correo,
    nombre,
    rol,
    datos,
    cursos,
    courseIds: [],
    estado: motivos.length ? 'error' : 'nuevo',
    motivos,
  };
}

/**
 * Valida filas contra la academia: cursos que existan, cuentas ya presentes,
 * rol de super-admin que no se toca y documentos de otra cuenta. Con
 * `dentroDelArchivo`, también correos y documentos repetidos entre filas.
 */
async function validar(
  academyId: number,
  filas: FilaImportada[],
  dentroDelArchivo: boolean
): Promise<FilaImportada[]> {
  if (dentroDelArchivo) {
    const correos = new Map<string, number>();
    const documentos = new Map<string, number>();
    for (const f of filas) {
      if (f.correo) {
        const previa = correos.get(f.correo);
        if (previa) f.motivos.push(`Correo repetido (fila ${previa})`);
        else correos.set(f.correo, f.fila);
      }
      const doc = f.datos.numero_documento;
      if (doc) {
        const previa = documentos.get(doc);
        if (previa) f.motivos.push(`Documento repetido (fila ${previa})`);
        else documentos.set(doc, f.fila);
      }
    }
  }

  const cursos = await db
    .select({ id: academyCourses.id, title: academyCourses.title })
    .from(academyCourses)
    .where(eq(academyCourses.academyId, academyId));
  const cursoPorNombre = new Map(
    cursos.map((c) => [c.title.trim().toLowerCase(), c.id])
  );

  const correos = [...new Set(filas.map((f) => f.correo).filter(Boolean))];
  const cuentas = correos.length
    ? await db
        .select({
          userId: academyUsers.userId,
          email: academyUsers.email,
          role: academyUsers.role,
        })
        .from(academyUsers)
        .where(
          and(
            eq(academyUsers.academyId, academyId),
            inArray(academyUsers.email, correos)
          )
        )
    : [];
  const cuentaPorCorreo = new Map(cuentas.map((c) => [c.email, c]));

  const docs = [
    ...new Set(filas.map((f) => f.datos.numero_documento).filter(Boolean)),
  ] as string[];
  const conDocumento = docs.length
    ? await db
        .select({
          documento: sql<string>`${academyEstudianteDatos.datos} ->> 'numero_documento'`,
          email: academyUsers.email,
        })
        .from(academyEstudianteDatos)
        .innerJoin(
          academyUsers,
          and(
            eq(academyUsers.academyId, academyEstudianteDatos.academyId),
            eq(academyUsers.userId, academyEstudianteDatos.userId)
          )
        )
        .where(
          and(
            eq(academyEstudianteDatos.academyId, academyId),
            inArray(
              sql`${academyEstudianteDatos.datos} ->> 'numero_documento'`,
              docs
            )
          )
        )
    : [];
  const correoPorDocumento = new Map(
    conDocumento.map((d) => [d.documento, d.email])
  );

  for (const f of filas) {
    f.courseIds = [];
    for (const nombre of f.cursos) {
      const id = cursoPorNombre.get(nombre.toLowerCase());
      if (id) f.courseIds.push(id);
      else f.motivos.push(`No existe el curso «${nombre}»`);
    }

    const cuenta = cuentaPorCorreo.get(f.correo);
    if (cuenta?.role === 'super-admin') {
      f.motivos.push('Es super-admin de la academia; no se cambia');
    } else if (cuenta && f.rol && cuenta.role !== f.rol) {
      f.motivos.push(
        `Ya está en la academia como ${cuenta.role}; cambia el rol en Usuarios y Roles`
      );
    }

    const doc = f.datos.numero_documento;
    const duenoDoc = doc ? correoPorDocumento.get(doc) : undefined;
    if (duenoDoc && duenoDoc !== f.correo) {
      f.motivos.push(`El documento ya es de ${duenoDoc}`);
    }

    f.motivos = [...new Set(f.motivos)];
    f.estado = f.motivos.length ? 'error' : cuenta ? 'existe' : 'nuevo';
  }
  return filas;
}

const filasDesde = (crudas: unknown[], desde: number) =>
  crudas.map((c, i) =>
    leerFila(
      c && typeof c === 'object' ? (c as Record<string, unknown>) : {},
      desde + i
    )
  );

/** Paso 1: revisa el archivo completo sin escribir nada. */
export async function validarImportacion(
  academyId: number,
  crudas: unknown[],
  desde = 2
) {
  return validar(academyId, filasDesde(crudas, desde), true);
}

export interface ResultadoImportacion {
  fila: number;
  correo: string;
  ok: boolean;
  accion?: 'creado' | 'vinculado' | 'actualizado';
  motivo?: string;
  correoEnviado?: boolean;
}

/** Paso 2: importa una tanda de filas ya revisadas. */
export async function importarTanda(
  academia: Academia,
  crudas: unknown[],
  numeros: number[],
  enviarCorreo: boolean
): Promise<ResultadoImportacion[]> {
  const filas = await validar(
    academia.id,
    crudas.map((c, i) =>
      leerFila(
        c && typeof c === 'object' ? (c as Record<string, unknown>) : {},
        numeros[i] ?? i + 2
      )
    ),
    true
  );

  const resultados: ResultadoImportacion[] = [];
  for (const f of filas) {
    if (f.estado === 'error' || !f.rol) {
      resultados.push({
        fila: f.fila,
        correo: f.correo,
        ok: false,
        motivo: f.motivos.join('; '),
      });
      continue;
    }
    try {
      const r = await agregarUsuario(academia, {
        email: f.correo,
        nombre: f.nombre,
        rol: f.rol,
        enviarCorreo,
      });
      const [cuenta] = await db
        .select({ userId: academyUsers.userId })
        .from(academyUsers)
        .where(
          and(
            eq(academyUsers.academyId, academia.id),
            eq(academyUsers.email, f.correo)
          )
        )
        .limit(1);
      if (!cuenta) throw new Error('La cuenta no quedó en la academia');

      if (Object.keys(f.datos).length > 0) {
        await db
          .insert(academyEstudianteDatos)
          .values({
            academyId: academia.id,
            userId: cuenta.userId,
            datos: f.datos,
          })
          .onConflictDoUpdate({
            target: [
              academyEstudianteDatos.academyId,
              academyEstudianteDatos.userId,
            ],
            set: {
              datos: sql`${academyEstudianteDatos.datos} || ${JSON.stringify(f.datos)}::jsonb`,
              updatedAt: new Date(),
            },
          });
      }
      for (const courseId of f.courseIds) {
        await matricularEstudiantes(academia.id, courseId, [cuenta.userId]);
      }

      resultados.push({
        fila: f.fila,
        correo: f.correo,
        ok: true,
        accion: r.creado ? 'creado' : r.vinculado ? 'vinculado' : 'actualizado',
        correoEnviado: r.correoEnviado,
      });
    } catch (error) {
      resultados.push({
        fila: f.fila,
        correo: f.correo,
        ok: false,
        motivo: error instanceof Error ? error.message : 'Error al importar',
      });
    }
  }
  return resultados;
}
