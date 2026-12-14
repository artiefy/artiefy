import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import {
  FiArrowLeft,
  FiBookOpen,
  FiCreditCard,
  FiFileText,
  FiSearch,
  FiUser,
} from 'react-icons/fi';

import { sesionEnAcademia } from '~/app/academia/_cache/academia';
import { AvisoPoliticaDatos } from '~/components/academy/aula/AvisoPoliticaDatos';
import { EncabezadoAula } from '~/components/academy/aula/EncabezadoAula';
import { FondoAula } from '~/components/academy/aula/FondoAula';
import { SinAcceso } from '~/components/academy/SinAcceso';
import ResponsiveSidebar, { type ItemMenu } from '~/components/eduAndAdmiMenu';
import Footer from '~/components/estudiantes/layout/Footer';
import { COLORES_MODO_OSCURO, GRISES_MODO_OSCURO } from '~/lib/academy/marca';
import { type Academia } from '~/server/academy/academias';
import { cursosDelMenu } from '~/server/academy/aula';
import { politicaPendiente } from '~/server/academy/autorizaciones';
import { type MoraEstudiante, moraEstudiante } from '~/server/academy/mora';
import { estadoSuscripcion } from '~/server/academy/suscripcion';
import {
  RUTA_DASHBOARD,
  type UsuarioAcademia,
} from '~/server/academy/usuarios';

import type { Route } from 'next';

/** Menú lateral del estudiante: sus opciones y sus cursos. */
function menuEstudiante(
  cursos: { id: number; title: string }[],
  volverA: string | null
): ItemMenu[] {
  // Sin "Inicio": el estudiante entra directo a sus cursos.
  return [
    {
      kind: 'group',
      id: 'cursos',
      icon: <FiBookOpen size={18} />,
      title: 'Mis cursos',
      items: [
        {
          title: 'Todos mis cursos',
          link: '/dashboard/student/mi-aprendizaje',
        },
        ...cursos.map((c) => ({
          title: c.title,
          link: `/dashboard/student/cursos/${c.id}`,
        })),
      ],
    },
    {
      kind: 'link',
      id: 'catalogo',
      icon: <FiSearch size={18} />,
      title: 'Explorar cursos',
      link: '/dashboard/student/catalogo',
    },
    {
      kind: 'link',
      id: 'historial',
      icon: <FiFileText size={18} />,
      title: 'Historial',
      link: '/dashboard/student/historial',
    },
    {
      kind: 'link',
      id: 'estado-de-cuenta',
      icon: <FiCreditCard size={18} />,
      title: 'Estado de cuenta',
      link: '/dashboard/student/estado-de-cuenta',
    },
    {
      kind: 'link',
      id: 'perfil',
      icon: <FiUser size={18} />,
      title: 'Perfil',
      link: '/dashboard/student/perfil',
    },
    ...(volverA
      ? [
          {
            kind: 'link' as const,
            id: 'volver',
            icon: <FiArrowLeft size={18} />,
            title: 'Volver a mi panel',
            link: volverA,
          },
        ]
      : []),
  ];
}

/**
 * Marco del estudiante de una academia: con el menú lateral, como el panel
 * del super-admin, pero con sus opciones y sus cursos. Dentro de cada curso
 * el contenido sigue igual. Exige una cuenta de ESTA academia; el personal
 * la ve en vista previa.
 */
export async function PanelEstudiante({
  params,
  render,
  permitirSuspendido = false,
}: {
  params: Promise<{ slug: string }>;
  // true: página que sigue disponible aunque el estudiante esté suspendido
  // por mora (estado de cuenta, perfil con notas, certificados).
  permitirSuspendido?: boolean;
  render: (s: {
    academia: Academia;
    cuenta: UsuarioAcademia;
    // true: super-admin o educador viendo el área del estudiante.
    previa: boolean;
  }) => React.ReactNode;
}) {
  const sesion = await sesionEnAcademia((await params).slug);
  if (!sesion) notFound();
  const { academia, cuenta } = sesion;
  if (!cuenta) {
    return <SinAcceso academia={academia} desactivada={sesion.desactivada} />;
  }
  // El acudiente (2.6) no entra al aula: tiene su propio panel.
  if (cuenta.role === 'acudiente') redirect('/dashboard/acudiente' as Route);
  // Como en Artiefy, el personal puede ver el área del estudiante: en vista
  // previa (todo abierto, sin guardar avance ni entregas).
  const previa = cuenta.role !== 'estudiante';
  const [mora, politica, cursos] = await Promise.all([
    moraEstudiante(academia.id, cuenta),
    previa
      ? Promise.resolve(null)
      : politicaPendiente(academia.id, cuenta.userId),
    cursosDelMenu(academia.id, cuenta.userId, previa),
  ]);
  const menu = menuEstudiante(
    cursos,
    previa ? RUTA_DASHBOARD[cuenta.role] : null
  );
  const bloqueada = mora.estado === 'suspendido' && !permitirSuspendido;
  // Academia suspendida con Artiefy (5.9): aviso neutral, sin deudas.
  const academiaSuspendida =
    !academia.esArtiefy &&
    (await estadoSuscripcion(academia.id)).estado === 'suspendida';
  return (
    <ResponsiveSidebar menu={menu}>
      <div className="min-h-dvh bg-background text-white">
        {/* Constelación de fondo (fixed, z-0); el contenido va encima. */}
        <FondoAula />
        <div className="relative z-10">
          <EncabezadoAula slug={academia.slug} compacto />
          {previa && (
            <div className="border-b border-amber-500/30 bg-amber-500/15 px-4 py-2 text-center text-sm font-medium text-amber-600">
              Vista previa del estudiante: ves todos los cursos con las clases
              abiertas. No se guarda avance ni entregas.{' '}
              <Link
                href={RUTA_DASHBOARD[cuenta.role] as Route}
                className="font-semibold underline"
              >
                Volver a mi panel
              </Link>
            </div>
          )}
          {politica && (
            <AvisoPoliticaDatos
              slug={academia.slug}
              version={politica.version}
            />
          )}
          <AvisoMora mora={mora} />
          {academiaSuspendida ? (
            <div className="mx-auto max-w-xl px-4 py-20 text-center">
              <h1 className="text-2xl font-bold text-foreground">
                La plataforma no está disponible por ahora
              </h1>
              <p className="mt-3 text-muted-foreground">
                Tus datos, notas y certificados están seguros. Si necesitas
                algo, comunícate con {academia.nombre}.
              </p>
            </div>
          ) : bloqueada ? (
            <BloqueoPorMora />
          ) : (
            render({ academia, cuenta, previa })
          )}
        </div>
        {/* Mismo pie de página de Artiefy (ya usa la marca de la academia).
          Su fondo es oscuro siempre: con los grises y el blanco originales
          aunque la academia esté en modo claro. */}
        <div
          style={
            {
              ...GRISES_MODO_OSCURO,
              ...COLORES_MODO_OSCURO,
              '--color-white': '#FFFFFF',
            } as React.CSSProperties
          }
        >
          <Footer />
        </div>
      </div>
    </ResponsiveSidebar>
  );
}

const cop = (n: number) =>
  `$ ${Math.round(n).toLocaleString('es-CO', { maximumFractionDigits: 0 })}`;

/** Aviso fijo de mora (5.4): en gracia, restringido o suspendido. */
function AvisoMora({ mora }: { mora: MoraEstudiante }) {
  if (mora.estado === 'al_dia') return null;
  const texto =
    mora.estado === 'gracia'
      ? `Tienes una cuota vencida (${cop(mora.vencido)}). Ponte al día para evitar restricciones.`
      : mora.estado === 'restringido'
        ? `Tienes ${cop(mora.vencido)} en cuotas vencidas: mientras tanto no puedes inscribirte en cursos nuevos.`
        : `Tu acceso a las clases está suspendido por ${cop(mora.vencido)} en cuotas vencidas. Tus notas y certificados siguen disponibles.`;
  return (
    <div
      className={`border-b px-4 py-2 text-center text-sm font-medium ${
        mora.estado === 'gracia'
          ? 'border-amber-500/30 bg-amber-500/15 text-amber-600'
          : 'border-red-500/30 bg-red-500/15 text-red-600'
      }`}
    >
      {texto}{' '}
      <Link
        href={'/dashboard/student/estado-de-cuenta' as Route}
        className="font-semibold underline"
      >
        Ver estado de cuenta
      </Link>
    </div>
  );
}

/** Pantalla de las páginas que no están disponibles en suspensión (5.5). */
function BloqueoPorMora() {
  const enlaces: [string, string][] = [
    ['/dashboard/student/estado-de-cuenta', 'Estado de cuenta'],
    ['/dashboard/student/historial', 'Historial académico'],
    ['/dashboard/student/perfil', 'Mis constancias'],
  ];
  return (
    <main className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="text-2xl font-bold text-foreground">
        Acceso suspendido por mora
      </h1>
      <p className="mt-3 text-muted-foreground">
        Las clases, contenidos y tareas se habilitan de nuevo en cuanto te
        pongas al día. Comunícate con la academia para pagar o acordar un plan
        de pago.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        {enlaces.map(([href, texto]) => (
          <Link
            key={href}
            href={href as Route}
            className="rounded-full border border-border/60 bg-card/40 px-4 py-2 text-sm font-semibold text-foreground hover:border-primary/50"
          >
            {texto}
          </Link>
        ))}
      </div>
    </main>
  );
}
