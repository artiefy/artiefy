// Permisos de los roles secundarios de una academia: secciones del panel de
// super-admin. Se usa en cliente y servidor.
//
// Permisos por acción (2.2): además de la sección completa ("finanzas"), un
// rol puede tener solo algunas acciones ("finanzas:ver", "finanzas:editar"…).
// Un rol solo LIMITA el acceso si tiene la marca "limitar" (los roles sin
// ella siguen siendo etiquetas, como antes). Quien tiene algún rol que
// limita ve y usa solo lo que sus roles permiten; la verificación ocurre en
// el servidor (API y páginas), no solo ocultando botones.

export const PERMISOS_ACADEMIA = [
  ['usuarios', 'Usuarios y roles'],
  ['tickets', 'Tickets'],
  ['estudiantes', 'Estudiantes'],
  ['grupos', 'Grupos'],
  ['formulario', 'Formulario'],
  ['cursos', 'Cursos'],
  ['proyectos', 'Proyectos'],
  ['programas', 'Programas'],
  ['finanzas', 'Finanzas'],
] as const;

export type Seccion = (typeof PERMISOS_ACADEMIA)[number][0];

export const ACCIONES = [
  ['ver', 'Ver'],
  ['crear', 'Crear'],
  ['editar', 'Editar'],
  ['eliminar', 'Eliminar'],
  ['exportar', 'Exportar'],
] as const;

export type Accion = (typeof ACCIONES)[number][0];

/** Marca de un rol que limita el acceso (no es solo una etiqueta). */
export const PERMISO_LIMITAR = 'limitar';

const SECCIONES = PERMISOS_ACADEMIA.map(([k]) => k) as string[];
const NOMBRES_ACCION = ACCIONES.map(([k]) => k) as string[];

/** ¿Es una clave de permiso válida? ("finanzas", "finanzas:ver", "limitar") */
export function esPermisoValido(p: string) {
  if (p === PERMISO_LIMITAR) return true;
  const [s, a] = p.split(':');
  return (
    SECCIONES.includes(s ?? '') &&
    (a === undefined || NOMBRES_ACCION.includes(a))
  );
}

/** ¿Los permisos dan esa acción en esa sección? */
export function permite(
  permisos: readonly string[],
  seccion: string,
  accion: Accion
) {
  return (
    permisos.includes(seccion) || permisos.includes(`${seccion}:${accion}`)
  );
}

/** Acción que corresponde a un método HTTP. */
export function accionDeMetodo(metodo: string): Accion {
  switch (metodo.toUpperCase()) {
    case 'POST':
      return 'crear';
    case 'PATCH':
    case 'PUT':
      return 'editar';
    case 'DELETE':
      return 'eliminar';
    default:
      return 'ver';
  }
}

// Sección de cada parte del panel y de la API. null = solo el dueño (sin
// roles que limiten): configuraciones, contrato, correo, seguridad…
const SECCION_DE: Record<string, Seccion | null> = {
  usuarios: 'usuarios',
  'roles-secundarios': 'usuarios',
  tickets: 'tickets',
  estudiantes: 'estudiantes',
  matriculas: 'estudiantes',
  anuncios: 'estudiantes',
  'solicitudes-datos': 'estudiantes',
  grupos: 'grupos',
  sesiones: 'grupos',
  formulario: 'formulario',
  inscripciones: 'formulario',
  cursos: 'cursos',
  lecciones: 'cursos',
  actividades: 'cursos',
  catalogos: 'cursos',
  parametros: 'cursos',
  proyectos: 'proyectos',
  programas: 'programas',
  finanzas: 'finanzas',
  recibos: 'finanzas',
};

/**
 * Sección y acción de una ruta del panel o de la API de la academia.
 * `{ libre: true }`: no requiere permiso (inicio del panel, soporte).
 */
export function permisoDeRuta(
  ruta: string,
  metodo: string
): { libre: true } | { seccion: Seccion | null; accion: Accion } {
  // /api/academia/<slug>/<parte>/…  ·  /academia/<slug>/dashboard/super-admin/<parte>/…
  const api = /^\/api\/academia\/[^/]+\/?([^/?]*)\/?([^/?]*)/.exec(ruta);
  const panel =
    /^(?:\/academia\/[^/]+)?\/dashboard\/super-admin\/?([^/?]*)\/?([^/?]*)/.exec(
      ruta
    );
  const m = api ?? panel;
  if (!m) return { libre: true };
  const [, parte = '', sub = ''] = m;
  if (!parte || parte === 'soporte') return { libre: true };
  if (parte === 'exportar') return { seccion: null, accion: 'exportar' };
  // Estudiantes › Grupos y Calendario son de la sección Grupos.
  const clave =
    parte === 'estudiantes' && (sub === 'grupos' || sub === 'calendario')
      ? 'grupos'
      : parte;
  return {
    seccion: SECCION_DE[clave] ?? null,
    accion: api ? accionDeMetodo(metodo) : 'ver',
  };
}

/** ¿Unos permisos limitados alcanzan para esa ruta y método? */
export function rutaPermitida(
  permisos: readonly string[],
  ruta: string,
  metodo: string
) {
  const p = permisoDeRuta(ruta, metodo);
  if ('libre' in p) return true;
  if (p.accion === 'exportar' && p.seccion === null) {
    return permisos.some((x) => x.endsWith(':exportar'));
  }
  return p.seccion !== null && permite(permisos, p.seccion, p.accion);
}
