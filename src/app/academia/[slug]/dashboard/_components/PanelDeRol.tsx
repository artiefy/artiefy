import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';

import { FaGraduationCap } from 'react-icons/fa';
import {
  FiBook,
  FiBookOpen,
  FiClipboard,
  FiCreditCard,
  FiEye,
  FiFileText,
  FiHome,
  FiLayers,
  FiMessageSquare,
  FiSettings,
  FiUsers,
} from 'react-icons/fi';

import { sesionEnAcademia } from '~/app/academia/_cache/academia';
import { AceptarContratoAcademia } from '~/components/academy/AceptarContratoAcademia';
import { ActivarSegundoFactor } from '~/components/academy/ActivarSegundoFactor';
import { AvisoSoporte } from '~/components/academy/AvisoSoporte';
import { CierreInactividad } from '~/components/academy/CierreInactividad';
import { LogoAcademia } from '~/components/academy/LogoAcademia';
import { SinAcceso } from '~/components/academy/SinAcceso';
import ResponsiveSidebar, { type ItemMenu } from '~/components/eduAndAdmiMenu';
import { rutaPermitida } from '~/lib/academy/permisos';
import { type Academia } from '~/server/academy/academias';
import {
  contratoPendiente,
  textoContrato,
  VERSION_CONTRATO,
} from '~/server/academy/contrato';
import { permisosLimitados } from '~/server/academy/roles-secundarios';
import {
  obtenerSeguridad,
  tieneSegundoFactor,
} from '~/server/academy/seguridad';
import { soporteActivo } from '~/server/academy/soporte';
import { estadoSuscripcion } from '~/server/academy/suscripcion';
import {
  ETIQUETA_ROL,
  RUTA_DASHBOARD,
  type UsuarioAcademia,
} from '~/server/academy/usuarios';
import { type AcademyRole } from '~/server/db/schema';

import type { Route } from 'next';

// Menú lateral de cada rol (mismo sidebar que el dashboard de Artiefy).
// Para el super-admin, la misma forma que el menú de super-admin de Artiefy,
// solo con las secciones de la academia. Las que aún no existen muestran
// "Próximamente" (super-admin/[...seccion]).
const MENU: Record<AcademyRole, ItemMenu[]> = {
  'super-admin': [
    {
      kind: 'link',
      id: 'inicio',
      icon: <FiHome size={18} />,
      title: 'Inicio',
      link: '/dashboard/super-admin',
    },
    {
      kind: 'group',
      id: 'usuarios-roles',
      icon: <FiUsers size={18} />,
      title: 'Usuarios y Roles',
      items: [
        { title: 'Todos', link: '/dashboard/super-admin/usuarios' },
        {
          title: 'Roles Secundarios',
          link: '/dashboard/super-admin/roles-secundarios',
        },
      ],
    },
    {
      kind: 'link',
      id: 'tickets',
      icon: <FiMessageSquare size={18} />,
      title: 'Tickets',
      link: '/dashboard/super-admin/tickets',
    },
    {
      kind: 'group',
      id: 'estudiantes',
      icon: <FaGraduationCap size={18} />,
      title: 'Estudiantes',
      items: [
        {
          title: 'Lista de Estudiantes',
          link: '/dashboard/super-admin/estudiantes',
        },
        { title: 'Grupos', link: '/dashboard/super-admin/estudiantes/grupos' },
        {
          title: 'Calendario',
          link: '/dashboard/super-admin/estudiantes/calendario',
        },
        {
          title: 'Anuncios',
          link: '/dashboard/super-admin/estudiantes/anuncios',
        },
        {
          title: 'Reporte académico',
          link: '/dashboard/super-admin/estudiantes/reporte-academico',
        },
        { title: 'Logs', link: '/dashboard/super-admin/estudiantes/logs' },
        {
          title: 'Solicitudes de datos',
          link: '/dashboard/super-admin/solicitudes-datos',
        },
      ],
    },
    // Igual que el grupo "Formulario" de Artiefy.
    {
      kind: 'group',
      id: 'formulario',
      icon: <FiClipboard size={18} />,
      title: 'Formulario',
      items: [
        {
          title: 'Formulario de inscripción',
          link: '/dashboard/super-admin/estudiantes/formulario',
        },
        {
          title: 'Fechas inscritas',
          link: '/dashboard/super-admin/estudiantes/formulario#fechas',
        },
        {
          title: 'Comerciales registrados',
          link: '/dashboard/super-admin/estudiantes/formulario#comerciales',
        },
        {
          title: 'Horarios registrados',
          link: '/dashboard/super-admin/cursos/configuraciones?tab=horarios',
        },
        {
          title: 'Sedes',
          link: '/dashboard/super-admin/cursos/configuraciones?tab=espacios',
        },
      ],
    },
    {
      kind: 'group',
      id: 'cursos',
      icon: <FiBook size={18} />,
      title: 'Cursos',
      items: [
        { title: 'Todos los Cursos', link: '/dashboard/super-admin/cursos' },
        {
          title: 'Top / Destacados',
          link: '/dashboard/super-admin/cursos/destacados',
        },
        {
          title: 'Configuraciones',
          link: '/dashboard/super-admin/cursos/configuraciones',
        },
        {
          title: 'Parámetros',
          link: '/dashboard/super-admin/cursos/parametros',
        },
      ],
    },
    {
      kind: 'link',
      id: 'proyectos',
      icon: <FiFileText size={18} />,
      title: 'Proyectos',
      link: '/dashboard/super-admin/proyectos',
    },
    {
      kind: 'link',
      id: 'programas',
      icon: <FiLayers size={18} />,
      title: 'Programas',
      link: '/dashboard/super-admin/programas',
    },
    {
      kind: 'group',
      id: 'finanzas',
      icon: <FiCreditCard size={18} />,
      title: 'Finanzas',
      items: [
        { title: 'Transacciones', link: '/dashboard/super-admin/finanzas' },
        {
          title: 'Reporte de cartera',
          link: '/dashboard/super-admin/finanzas/cartera',
        },
        {
          title: 'Conceptos de cobro',
          link: '/dashboard/super-admin/finanzas/conceptos',
        },
        {
          title: 'Planes de pago',
          link: '/dashboard/super-admin/finanzas/planes',
        },
        {
          title: 'Descuentos y becas',
          link: '/dashboard/super-admin/finanzas/descuentos',
        },
        {
          title: 'Caja y cierre diario',
          link: '/dashboard/super-admin/finanzas/caja',
        },
        {
          title: 'Pagos en línea',
          link: '/dashboard/super-admin/finanzas/pagos-en-linea',
        },
        {
          title: 'Facturación electrónica',
          link: '/dashboard/super-admin/finanzas/facturas',
        },
        {
          title: 'Solicitudes de certificado',
          link: '/dashboard/super-admin/finanzas/certificados',
        },
      ],
    },
    {
      kind: 'group',
      id: 'configuraciones',
      icon: <FiSettings size={18} />,
      title: 'Configuraciones',
      items: [
        {
          title: 'Datos de la academia',
          link: '/dashboard/super-admin/configuracion/datos',
        },
        {
          title: 'Colores',
          link: '/dashboard/super-admin/configuracion/colores',
        },
        {
          title: 'Correo de la academia',
          link: '/dashboard/super-admin/configuracion/correo',
        },
        {
          title: 'Logo, favicon e isotipo',
          link: '/dashboard/super-admin/configuracion/logos',
        },
        {
          title: 'Formulario de inscripción',
          link: '/dashboard/super-admin/configuracion/formulario',
        },
        {
          title: 'Configuración académica',
          link: '/dashboard/super-admin/configuracion/academica',
        },
        {
          title: 'Cobros, mora y retiros',
          link: '/dashboard/super-admin/configuracion/cobro',
        },
        {
          title: 'Seguridad de acceso',
          link: '/dashboard/super-admin/configuracion/seguridad',
        },
        {
          title: 'Pagos en línea (PayU)',
          link: '/dashboard/super-admin/configuracion/payu',
        },
      ],
    },
    {
      kind: 'link',
      id: 'vista-estudiante',
      icon: <FiEye size={18} />,
      title: 'Ver como estudiante',
      link: '/dashboard/student',
    },
  ],
  educador: [
    {
      kind: 'link',
      id: 'inicio',
      icon: <FiHome size={18} />,
      title: 'Inicio',
      link: '/dashboard/educator',
    },
    {
      kind: 'link',
      id: 'cursos',
      icon: <FiBookOpen size={18} />,
      title: 'Mis cursos',
      link: '/dashboard/educator#cursos',
    },
    {
      kind: 'link',
      id: 'vista-estudiante',
      icon: <FiEye size={18} />,
      title: 'Ver como estudiante',
      link: '/dashboard/student',
    },
  ],
  // Acudiente (2.6): solo sus estudiantes a cargo.
  acudiente: [
    {
      kind: 'link',
      id: 'inicio',
      icon: <FiHome size={18} />,
      title: 'Mis estudiantes',
      link: '/dashboard/acudiente',
    },
  ],
  estudiante: [
    {
      kind: 'link',
      id: 'inicio',
      icon: <FiHome size={18} />,
      title: 'Inicio',
      link: '/dashboard/student',
    },
    {
      kind: 'link',
      id: 'cursos',
      icon: <FiBookOpen size={18} />,
      title: 'Mis cursos',
      link: '/dashboard/student#cursos',
    },
  ],
};

/**
 * Estructura común de los paneles de una academia: el dashboard de Artiefy
 * (sidebar y barra superior) con el menú del rol. Exige una cuenta de ESTA
 * academia con el rol del panel; con otro rol, la manda a su propio panel.
 */
/** Menú con solo las secciones que permiten los roles de la cuenta (2.2). */
function filtrarMenu(menu: ItemMenu[], permisos: string[]): ItemMenu[] {
  return menu.flatMap((item): ItemMenu[] => {
    if (item.kind === 'link') {
      return rutaPermitida(permisos, item.link, 'GET') ? [item] : [];
    }
    if (item.kind === 'group') {
      const items = item.items.filter((i) =>
        i.link ? rutaPermitida(permisos, i.link, 'GET') : true
      );
      return items.length ? [{ ...item, items }] : [];
    }
    return [item];
  });
}

export async function PanelDeRol({
  params,
  rol,
  render,
  saludo = true,
  anchoCompleto = false,
}: {
  params: Promise<{ slug: string }>;
  rol: AcademyRole;
  // false en las subpáginas (cursos, configuraciones…): sin el "Hola".
  saludo?: boolean;
  // true: sin el ancho máximo (pantallas tipo hoja, como la de estudiantes).
  anchoCompleto?: boolean;
  render: (s: {
    academia: Academia;
    cuenta: UsuarioAcademia;
  }) => React.ReactNode;
}) {
  const sesion = await sesionEnAcademia((await params).slug);
  if (!sesion) notFound();
  const { academia, cuenta } = sesion;
  if (!cuenta) {
    return <SinAcceso academia={academia} desactivada={sesion.desactivada} />;
  }
  if (cuenta.role !== rol) redirect(RUTA_DASHBOARD[cuenta.role] as Route);
  // Roles secundarios que limitan el acceso (2.2): la página se valida en
  // el servidor y el menú solo muestra lo permitido.
  const permisos =
    rol === 'super-admin'
      ? await permisosLimitados(academia.id, cuenta.id)
      : null;
  const rutaActual = (await headers()).get('x-academia-ruta') ?? '';
  const sinPermiso = !!permisos && !rutaPermitida(permisos, rutaActual, 'GET');
  const menu = permisos ? filtrarMenu(MENU[rol], permisos) : MENU[rol];
  // Modo soporte de Artiefy (2.3): cuenta sintética, aviso fijo y sin
  // pedirle a soporte que acepte el contrato en nombre de la academia.
  const soporte =
    cuenta.id === -1 ? await soporteActivo(academia.id, cuenta.userId) : null;
  // Contrato con Artiefy (7.4): sin aceptarlo, el panel no se usa.
  const pedirContrato =
    rol === 'super-admin' && !soporte && (await contratoPendiente(academia));
  // Seguridad de acceso (2.7): segundo factor y cierre por inactividad.
  const seguridad =
    rol === 'super-admin' ? await obtenerSeguridad(academia.id) : null;
  // Suscripción con Artiefy (5.9): en mora, solo exportar los datos.
  const enMora =
    rol === 'super-admin' &&
    !academia.esArtiefy &&
    (await estadoSuscripcion(academia.id)).estado !== 'al_dia';
  const faltaSegundoFactor =
    !!seguridad?.exigirSegundoFactor && !(await tieneSegundoFactor());

  return (
    <ResponsiveSidebar menu={menu}>
      {soporte && (
        <AvisoSoporte
          slug={academia.slug}
          motivo={soporte.motivo}
          expira={soporte.expira.toISOString()}
        />
      )}
      <main
        className={
          anchoCompleto
            ? 'w-full p-4 text-white sm:px-6'
            : 'mx-auto max-w-6xl px-4 py-8 text-white sm:px-6'
        }
      >
        {saludo && (
          <div className="mb-8 flex items-center gap-4">
            <LogoAcademia {...academia} className="h-12 sm:h-14" />
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-primary sm:text-3xl">
                Hola, {cuenta.name?.split(' ')[0] ?? 'bienvenido'}
              </h1>
              <p className="text-white/60">
                {academia.nombre} · {ETIQUETA_ROL[cuenta.role]}
              </p>
            </div>
          </div>
        )}
        {!!seguridad?.inactividadMinutos && (
          <CierreInactividad minutos={seguridad.inactividadMinutos} />
        )}
        {sinPermiso ? (
          <div className="mx-auto max-w-lg rounded-2xl border border-red-400/30 bg-red-400/10 p-6 text-center">
            <h1 className="text-xl font-bold text-white">Acceso denegado</h1>
            <p className="mt-2 text-sm text-white/70">
              Tu rol no tiene permiso para ver esta sección. Pídele acceso al
              administrador de la academia.
            </p>
          </div>
        ) : enMora ? (
          <div className="mx-auto max-w-lg space-y-4 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-6 text-center">
            <h1 className="text-xl font-bold text-white">
              Suscripción con Artiefy en mora
            </h1>
            <p className="text-sm text-white/70">
              Las funciones de gestión están en pausa hasta que se reactive la
              suscripción. Tus datos no se borran y puedes descargarlos todos
              cuando quieras.
            </p>
            <a
              href={`/api/academia/${academia.slug}/exportar`}
              className="inline-flex h-10 items-center rounded-full bg-[var(--ac-primario)] px-5 text-sm font-semibold text-[var(--ac-primario-texto)]"
            >
              Descargar todos los datos (ZIP de CSV)
            </a>
          </div>
        ) : faltaSegundoFactor ? (
          <ActivarSegundoFactor />
        ) : pedirContrato ? (
          <AceptarContratoAcademia
            slug={academia.slug}
            academia={academia.nombre}
            version={VERSION_CONTRATO}
            texto={textoContrato(academia.nombre)}
          />
        ) : (
          render({ academia, cuenta })
        )}
      </main>
    </ResponsiveSidebar>
  );
}
