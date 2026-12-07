'use client';
import { type JSX, useEffect, useState } from 'react';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { UserButton, useUser } from '@clerk/nextjs';
import { AnimatePresence, motion } from 'framer-motion';
import { FaGraduationCap, FaWhatsapp } from 'react-icons/fa';
import {
  FiAward,
  FiBook,
  FiBookOpen,
  FiChevronDown,
  FiChevronRight,
  FiCreditCard,
  FiFileText,
  FiHome,
  FiLayers,
  FiMenu,
  FiMessageSquare,
  FiSettings,
  FiShieldOff,
  FiUser,
  FiUsers,
  FiX,
} from 'react-icons/fi';

import { CambiarVistaAcademia } from '~/components/academy/CambiarVistaAcademia';
import { useMarca } from '~/components/marca/MarcaProvider';
import { TicketNotificationBell } from '~/components/TicketNotificationBell';
import { useFinancialsSummary } from '~/hooks/useFinancialsSummary';
import { useTicketsUnread } from '~/hooks/useTicketsUnread';
import { cn } from '~/lib/utils';

import { ModalError } from './educators/modals/modalError';

interface ResponsiveSidebarProps {
  children: React.ReactNode;
  // Menú propio (academias): reemplaza el menú por rol de Artiefy y oculta lo
  // que es solo de Artiefy (tickets, finanzas). Mismos ítems que el menú de
  // super-admin de Artiefy: enlaces y grupos con subítems.
  menu?: ItemMenu[];
}

interface NavSubItem {
  title: string;
  link?: string;
}

interface NavLinkItem {
  kind: 'link';
  id: string;
  icon: JSX.Element;
  title: string;
  link: string;
  badge?: number;
}

interface NavPlaceholderItem {
  kind: 'placeholder';
  id: string;
  icon: JSX.Element;
  title: string;
}

interface NavGroupItem {
  kind: 'group';
  id: string;
  icon: JSX.Element;
  title: string;
  extra?: JSX.Element;
  items: NavSubItem[];
}

type SuperAdminNavItem = NavLinkItem | NavPlaceholderItem | NavGroupItem;

/** Ítem del menú lateral (las academias pasan los suyos por `menu`). */
export type ItemMenu = SuperAdminNavItem;

const ResponsiveSidebar = ({ children, menu }: ResponsiveSidebarProps) => {
  const { user } = useUser();
  const { totalUnread } = useTicketsUnread(); // ✅ Agregar esto
  // Solo el super-admin de Artiefy muestra el total recaudado.
  const { totalRecaudado } = useFinancialsSummary(
    !menu && user?.publicMetadata?.role === 'super-admin'
  );

  const sidebarUserName =
    user?.fullName ??
    user?.username ??
    user?.primaryEmailAddress?.emailAddress ??
    'Usuario';
  const sidebarUserInitial = sidebarUserName.charAt(0).toUpperCase();
  // En una academia, con el menú abierto se ve su logo en vez del nombre.
  const marca = useMarca();
  const logoAcademia = marca.esAcademia ? marca.logoUrl : null;
  // Con el menú cerrado, el isotipo (o el favicon) de la academia.
  const isotipoAcademia = marca.esAcademia ? (marca.isotipoUrl ?? null) : null;

  const [isOpen, setIsOpen] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [openMenus, setOpenMenus] = useState<Record<string, boolean>>({});
  const pathname = usePathname();

  const toggleMenu = (id: string) =>
    setOpenMenus((prev) => ({ ...prev, [id]: !prev[id] }));

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth <= 768;
      setIsMobile(mobile);
      if (!mobile) {
        setIsOpen(false);
      }
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const navItemsEducator = [
    {
      icon: <FiHome size={18} />,
      title: 'Inicio',
      id: 'home',
      link: '/dashboard/educadores',
    },
    {
      icon: <FiFileText size={18} />,
      title: 'Proyectos',
      id: 'resources',
      link: '/dashboard/educadores/proyectos',
    },
    {
      icon: <FiMessageSquare size={18} />,
      title: 'Foros',
      id: 'forum',
      link: '/dashboard/educadores/foro',
    },
    {
      icon: <FiUser size={18} />,
      title: 'Perfil',
      id: 'profile',
      link: '/',
    },
    {
      icon: <FiShieldOff size={18} />,
      title: 'Reportar errores',
      id: 'errores',
      onClick: () => setIsModalOpen(true),
    },
    {
      icon: <FiSettings size={18} />,
      title: 'Configuraciones',
      id: 'settings',
      link: '/',
    },
  ];

  const navItemsAdmin = [
    {
      icon: <FiHome size={18} />,
      title: 'Home',
      id: 'home',
      link: '/dashboard/admin',
    },
    {
      icon: <FiBook size={18} />,
      title: 'Cursos',
      id: 'courses',
      link: '/dashboard/admin/cursos',
    },
    {
      icon: <FiFileText size={18} />,
      title: 'Proyectos',
      id: 'Proyectos',
      link: '/dashboard/admin2/app/proyectos',
    },
    {
      icon: <FiUser size={18} />,
      title: 'Perfil',
      id: 'profile',
      link: '/dashboard/admin2/app/perfil',
    },
    {
      icon: <FiSettings size={18} />,
      title: 'Configuraciones',
      id: 'settings',
      link: '/dashboard/admin2/app/configuracion',
    },
    {
      icon: <FiMessageSquare size={18} />,
      title: 'Foro',
      id: 'foro',
      link: '/dashboard/admin/foro',
    },
    {
      icon: <FiMessageSquare size={18} />,
      title: 'Tickets',
      id: 'tickets',
      link: '/dashboard/admin/tickets',
    },
  ];

  let navItems: {
    icon: JSX.Element;
    title: string;
    id: string;
    link?: string;
    onClick?: () => void;
    badge?: number;
  }[] = [];

  // Con `menu` (academias) se dibuja abajo con renderSuperAdminItem.
  if (menu) {
    navItems = [];
  } else if (user?.publicMetadata?.role === 'admin') {
    navItems = navItemsAdmin;
  } else if (user?.publicMetadata?.role === 'educador') {
    navItems = navItemsEducator;
  }

  const superAdminNav: SuperAdminNavItem[] = [
    {
      kind: 'placeholder',
      id: 'inicio',
      icon: <FiHome size={18} />,
      title: 'Inicio',
    },
    {
      kind: 'group',
      id: 'usuarios-roles',
      icon: <FiUsers size={18} />,
      title: 'Usuarios y Roles',
      items: [
        { title: 'Todos', link: '/dashboard/super-admin' },
        {
          title: 'Roles Secundarios',
          link: '/dashboard/super-admin/usuariosRoles',
        },
      ],
    },
    {
      kind: 'link',
      id: 'tickets',
      icon: <FiMessageSquare size={18} />,
      title: 'Tickets',
      link: '/dashboard/super-admin/tickets',
      badge: totalUnread > 0 ? totalUnread : undefined,
    },
    {
      kind: 'group',
      id: 'estudiantes',
      icon: <FaGraduationCap size={18} />,
      title: 'Builders',
      items: [
        {
          title: 'Lista de Builders',
          link: '/dashboard/super-admin/programs/enrolled_users',
        },
        { title: 'Grupos', link: '/dashboard/super-admin/grupos' },
        {
          title: 'Logs credenciales',
          link: '/dashboard/super-admin/credentials-logs',
        },
        {
          title: 'Correos a Secretaría',
          link: '/dashboard/super-admin/correos-secretaria',
        },
        {
          title: 'Control de Accesos',
          link: '/dashboard/super-admin/subscription',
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
          link: '/dashboard/super-admin/courses/topFeature',
        },
        {
          title: 'Configuraciones',
          link: '/dashboard/super-admin/cursos/configuraciones',
        },
        { title: 'Parámetros', link: '/dashboard/super-admin/parametros' },
      ],
    },
    {
      kind: 'group',
      id: 'proyectos',
      icon: <FiFileText size={18} />,
      title: 'Proyectos',
      items: [
        {
          title: 'Proyectos de Estudiantes',
          link: '/dashboard/super-admin/projects',
        },
        {
          title: 'Proyectos Guiados',
          link: '/dashboard/super-admin/proyectos-guiados',
        },
      ],
    },
    {
      kind: 'group',
      id: 'programas',
      icon: <FiLayers size={18} />,
      title: 'Programas',
      items: [
        {
          title: 'Todos los programas',
          link: '/dashboard/super-admin/programs',
        },
        { title: 'Materias', link: '/dashboard/super-admin/materias' },
      ],
    },
    {
      kind: 'group',
      id: 'finanzas',
      icon: <FiCreditCard size={18} />,
      title: 'Finanzas',
      extra:
        totalRecaudado > 0 ? (
          <span
            className="
              rounded bg-green-500/20 px-1.5 py-0.5 text-[10px]
              font-semibold whitespace-nowrap text-green-400
            "
          >
            ${(totalRecaudado / 1000000).toFixed(1)}M
          </span>
        ) : undefined,
      items: [
        {
          title: 'Historial de Transacciones',
          link: '/dashboard/transaction-history',
        },
        {
          title: 'Sesión 2',
          link: '/dashboard/super-admin/whatsapp/sesion2',
        },
      ],
    },
    {
      kind: 'group',
      id: 'whatsapp',
      icon: <FaWhatsapp size={18} />,
      title: 'WhatsApp',
      items: [
        { title: 'Soporte', link: '/dashboard/super-admin/whatsapp/soporte' },
      ],
    },
    {
      kind: 'link',
      id: 'foros',
      icon: <FiMessageSquare size={18} />,
      title: 'Foros',
      link: '/dashboard/super-admin/foro',
    },
    {
      kind: 'placeholder',
      id: 'educacion',
      icon: <FiBookOpen size={18} />,
      title: 'Educación',
    },
    {
      kind: 'link',
      id: 'academy',
      icon: <FiAward size={18} />,
      title: 'Academias',
      link: '/dashboard/super-admin/academias',
    },
    {
      kind: 'group',
      id: 'formulario',
      icon: <FiFileText size={18} />,
      title: 'Formulario',
      items: [
        {
          title: 'Documentos de inscripción',
          link: '/dashboard/super-admin/form-inscription/documentos',
        },
        {
          title: 'Fechas inscritas',
          link: '/dashboard/super-admin/form-inscription/dates',
        },
        {
          title: 'Comerciales registrados',
          link: '/dashboard/super-admin/form-inscription/comercials',
        },
        {
          title: 'Horarios registrados',
          link: '/dashboard/super-admin/form-inscription/horario',
        },
        {
          title: 'Sedes',
          link: '/dashboard/super-admin/form-inscription/sedes',
        },
      ],
    },
  ];

  const [activeItem, setActiveItem] = useState('home');

  // El resaltado de los items reales (con ruta) se calcula a partir de
  // `pathname`; `activeItem` solo sirve para los placeholders sin ruta
  // (Inicio, Educación, Academy, etc.), así que se limpia en cada navegación
  // para que no quede un item viejo marcado junto con la ruta actual.
  useEffect(() => {
    setActiveItem('');
  }, [pathname]);

  const shouldShowText = isMobile ? isOpen : isHovered;
  const sidebarWidth = shouldShowText ? 'w-56' : 'w-16';

  // Los home de cada rol no deben quedarse "activos" en cualquier página
  // (todo vive bajo ese prefijo); el resto de enlaces sí se mantienen en
  // azul mientras la ruta actual esté dentro de esa sección (ej. ver el
  // detalle de un curso mantiene "Cursos" resaltado).
  const dashboardRoots = [
    '/dashboard/super-admin',
    '/dashboard/admin',
    '/dashboard/educadores',
  ];
  const isNavLinkActive = (link?: string) => {
    if (!link || !pathname) return false;
    if (pathname === link) return true;
    if (dashboardRoots.includes(link)) return false;
    return pathname.startsWith(`${link}/`);
  };

  const renderSubItem = (sub: NavSubItem, idx: number) => {
    if (!sub.link) {
      return (
        <li key={idx}>
          <span
            className="
              flex cursor-default items-center gap-2 rounded-lg px-2 py-1.5
              text-xs text-gray-500
            "
          >
            <span className="size-1 shrink-0 rounded-full bg-gray-600" />
            {sub.title}
          </span>
        </li>
      );
    }
    const isActive = isNavLinkActive(sub.link);
    return (
      <li key={idx}>
        <Link
          href={sub.link}
          className={cn(
            `
              flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs
              text-white transition-all duration-300
              hover:text-primary
            `,
            isActive && 'text-primary'
          )}
        >
          <span
            className={cn(
              'size-1 shrink-0 rounded-full bg-gray-500',
              isActive && 'bg-primary'
            )}
          />
          {sub.title}
        </Link>
      </li>
    );
  };

  const renderSuperAdminItem = (item: SuperAdminNavItem) => {
    if (item.kind === 'placeholder') {
      const isActive = activeItem === item.id;
      return (
        <li key={item.id}>
          <button
            type="button"
            onClick={() => setActiveItem(item.id)}
            className={cn(
              `
                group relative flex w-full items-center rounded-lg p-2
                text-white transition-all duration-200
              `,
              !shouldShowText && 'justify-center'
            )}
            title={!shouldShowText ? item.title : undefined}
          >
            {isActive && (
              <span
                className="
                  absolute top-1/2 left-0 h-5 w-[3px] -translate-y-1/2
                  rounded-r bg-primary
                "
              />
            )}
            <span
              className={cn(
                `
                  relative inline-flex transition-all duration-200
                  group-hover:scale-110 group-hover:brightness-125
                `,
                isActive ? 'text-primary' : 'text-gray-300'
              )}
            >
              {item.icon}
            </span>
            {shouldShowText && (
              <span
                className={cn(
                  `
                    ml-2.5 flex-1 text-left text-xs font-medium
                    whitespace-nowrap transition-all duration-200
                    group-hover:scale-105 group-hover:brightness-125
                  `,
                  isActive && 'text-primary'
                )}
              >
                {item.title}
              </span>
            )}
          </button>
        </li>
      );
    }

    if (item.kind === 'link') {
      const isActive = isNavLinkActive(item.link);
      return (
        <li key={item.id}>
          <Link
            href={item.link}
            className={cn(
              `
                group relative flex items-center rounded-lg p-2 text-white
                transition-all duration-200
              `,
              !shouldShowText && 'justify-center'
            )}
            title={!shouldShowText ? item.title : undefined}
          >
            {isActive && (
              <span
                className="
                  absolute top-1/2 left-0 h-5 w-[3px] -translate-y-1/2
                  rounded-r bg-primary
                "
              />
            )}
            <span
              className={cn(
                `
                  relative inline-flex transition-all duration-200
                  group-hover:scale-110 group-hover:brightness-125
                `,
                isActive ? 'text-primary' : 'text-gray-300'
              )}
            >
              {item.icon}
              {!shouldShowText && item.badge && item.badge > 0 && (
                <span
                  className="
                    absolute -top-2 -right-2 flex h-4 min-w-[16px]
                    animate-pulse items-center justify-center rounded-full
                    bg-red-600 px-1 text-[9px] font-bold text-white ring-1
                    ring-background
                  "
                >
                  {item.badge > 99 ? '99+' : item.badge}
                </span>
              )}
            </span>
            {shouldShowText && (
              <span
                className={cn(
                  `
                    ml-2.5 flex items-center text-xs font-medium
                    whitespace-nowrap transition-all duration-200
                    group-hover:scale-105 group-hover:brightness-125
                  `,
                  isActive && 'text-primary'
                )}
              >
                {item.title}
                {item.badge && item.badge > 0 && (
                  <span
                    className="
                      ml-2 flex h-5 min-w-[20px] animate-pulse items-center
                      justify-center rounded-full bg-red-600 px-1.5 text-[10px]
                      font-bold text-white
                    "
                  >
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </span>
            )}
          </Link>
        </li>
      );
    }

    const isMenuOpen = !!openMenus[item.id];
    const hasActiveChild = item.items.some((sub) => isNavLinkActive(sub.link));
    return (
      <li key={item.id}>
        <button
          type="button"
          onClick={() => shouldShowText && toggleMenu(item.id)}
          className={cn(
            `
              group relative flex w-full items-center rounded-lg p-2
              text-white transition-all duration-300
            `,
            !shouldShowText && 'justify-center'
          )}
          title={!shouldShowText ? item.title : undefined}
        >
          {hasActiveChild && (
            <span
              className="
                absolute top-1/2 left-0 h-5 w-[3px] -translate-y-1/2 rounded-r
                bg-primary
              "
            />
          )}
          <span
            className={cn(
              `
                inline-flex transition-all duration-200
                group-hover:scale-110 group-hover:brightness-125
              `,
              hasActiveChild ? 'text-primary' : 'text-gray-300'
            )}
          >
            {item.icon}
          </span>
          {shouldShowText && (
            <>
              <span
                className={cn(
                  `
                    ml-2.5 w-32 shrink-0 text-left text-xs font-medium
                    whitespace-nowrap transition-all duration-200
                    group-hover:scale-105 group-hover:brightness-125
                  `,
                  hasActiveChild && 'text-primary'
                )}
              >
                {item.title}
              </span>
              <div className="flex items-center gap-2">
                {item.extra}
                {isMenuOpen ? (
                  <FiChevronDown size={16} />
                ) : (
                  <FiChevronRight size={16} />
                )}
              </div>
            </>
          )}
        </button>
        <AnimatePresence initial={false}>
          {isMenuOpen && shouldShowText && (
            <motion.ul
              key="submenu"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.25, ease: 'easeInOut' }}
              className="ml-4 space-y-0.5 overflow-hidden"
            >
              {item.items.map(renderSubItem)}
            </motion.ul>
          )}
        </AnimatePresence>
      </li>
    );
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Overlay uniforme con desenfoque detrás del sidebar al expandirse:
          cubre toda la pantalla parejo, sin división entre el sidebar y el
          resto. En móvil además cierra el sidebar al tocar fuera. */}
      {shouldShowText && (
        <div
          onClick={() => isMobile && setIsOpen(false)}
          className={cn(
            `
              fixed inset-0 z-[35] bg-black/60 backdrop-blur-md
              transition-opacity duration-300
            `,
            !isMobile && 'pointer-events-none'
          )}
          aria-hidden="true"
        />
      )}

      {/* Navbar */}
      <nav className="fixed top-0 z-40 w-full bg-transparent">
        <div
          className="
            py-1.5 pr-2.5 pl-3
            lg:pr-4
          "
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {/* Botón menú hamburguesa / cerrar, solo en móvil. Vive en el
                  flujo normal del navbar (no fixed) para no solaparse con el
                  avatar/nombre de usuario que va al lado. */}
              {isMobile && (
                <button
                  onClick={() => setIsOpen(!isOpen)}
                  className="
                    rounded-lg p-2 text-white
                    hover:bg-gray-100
                    focus:ring-2 focus:ring-gray-200 focus:outline-hidden
                    md:hidden
                  "
                  aria-controls="sidebar"
                  aria-expanded={isOpen}
                >
                  {isOpen ? <FiX size={20} /> : <FiMenu size={20} />}
                </button>
              )}
              {shouldShowText && logoAcademia ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logoAcademia}
                  alt={marca.nombre}
                  className="h-9 max-w-[200px] object-contain object-left"
                />
              ) : !shouldShowText && isotipoAcademia ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={isotipoAcademia}
                  alt={marca.nombre}
                  className="size-8 shrink-0 object-contain"
                />
              ) : (
                <div className="flex items-center gap-2 rounded-full">
                  <div
                    className="
                    flex size-8 shrink-0 items-center justify-center
                    rounded-full bg-primary text-sm font-bold text-black
                  "
                  >
                    {sidebarUserInitial}
                  </div>
                  {shouldShowText && (
                    <span className="truncate text-sm font-semibold text-white">
                      {sidebarUserName}
                    </span>
                  )}
                </div>
              )}
            </div>
            <div className="flex items-center gap-3">
              <ModalError
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
              />
              {!menu && (
                <div
                  className="
                    liquid-glass mobile-header-floating-control flex size-10
                    items-center justify-center rounded-full !bg-[#01152d]/55
                    !backdrop-blur-2xl !backdrop-saturate-150
                  "
                >
                  <TicketNotificationBell />
                </div>
              )}
              <CambiarVistaAcademia />
              <div
                className="
                  liquid-glass mobile-header-floating-control flex
                  items-center justify-center rounded-full !bg-[#01152d]/55
                  py-1 pr-3 pl-1 !backdrop-blur-2xl !backdrop-saturate-150
                "
              >
                <UserButton
                  showName={!isMobile}
                  appearance={{
                    elements: {
                      userButtonBox: '!flex-row-reverse',
                      userButtonAvatarBox: '!size-8 !rounded-full !bg-primary',
                      userButtonOuterIdentifier:
                        '!text-sm !font-bold !text-white',
                    },
                    variables: {
                      colorForeground: '#000000',
                    },
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </nav>

      {/* Sidebar */}
      <aside
        onMouseEnter={() => !isMobile && setIsHovered(true)}
        onMouseLeave={() => !isMobile && setIsHovered(false)}
        className={cn(
          `
            fixed top-[44px] left-0 z-40 flex h-[calc(100vh-44px)] flex-col
            transition-all duration-300
          `,
          shouldShowText ? 'bg-transparent' : 'bg-background dark:bg-gray-800',
          sidebarWidth,
          isMobile && !isOpen && '-translate-x-full'
        )}
        aria-label="Sidebar"
      >
        <div
          className="
            hide-scrollbar min-h-0 flex-1 overflow-x-hidden overflow-y-auto
            bg-transparent px-2 pb-4
          "
        >
          <ul className="mt-3 space-y-1.5 font-medium">
            {navItems.map((item) => {
              const isActive = item.link
                ? isNavLinkActive(item.link)
                : activeItem === item.id;
              return (
                <li key={item.id} onClick={item.onClick}>
                  <Link
                    href={item.link ?? '#'}
                    onClick={() => setActiveItem(item.id)}
                    className={cn(
                      `
                      group relative flex items-center rounded-lg p-2 text-white
                      transition-all duration-200
                    `,
                      !shouldShowText && 'justify-center'
                    )}
                    title={!shouldShowText ? item.title : undefined}
                  >
                    {isActive && (
                      <span
                        className="
                        absolute top-1/2 left-0 h-5 w-[3px] -translate-y-1/2
                        rounded-r bg-primary
                      "
                      />
                    )}
                    <span
                      className={cn(
                        `
                        relative inline-flex transition-all duration-200
                        group-hover:scale-110 group-hover:brightness-125
                      `,
                        isActive ? 'text-primary' : 'text-gray-300'
                      )}
                    >
                      {item.icon}
                      {/* ✅ Badge cuando el sidebar está CERRADO - aparece sobre el ícono */}
                      {!shouldShowText && item.badge && item.badge > 0 && (
                        <span
                          className="
                          absolute -top-2 -right-2 flex h-4 min-w-[16px]
                          animate-pulse items-center justify-center rounded-full
                          bg-red-600 px-1 text-[9px] font-bold text-white ring-1
                          ring-background
                        "
                        >
                          {item.badge > 99 ? '99+' : item.badge}
                        </span>
                      )}
                    </span>
                    {/* ✅ Badge cuando el sidebar está ABIERTO - aparece al final del texto */}
                    {shouldShowText && (
                      <span
                        className={cn(
                          `
                          ml-2.5 flex items-center text-xs font-medium
                          whitespace-nowrap transition-all duration-200
                          group-hover:scale-105 group-hover:brightness-125
                        `,
                          isActive && 'text-primary'
                        )}
                      >
                        {item.title}
                        {item.badge && item.badge > 0 && (
                          <span
                            className="
                            ml-2 flex h-5 min-w-[20px] animate-pulse
                            items-center justify-center rounded-full bg-red-600
                            px-1.5 text-[10px] font-bold text-white
                          "
                          >
                            {item.badge > 99 ? '99+' : item.badge}
                          </span>
                        )}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}

            {menu
              ? menu.map(renderSuperAdminItem)
              : user?.publicMetadata?.role === 'super-admin' &&
                superAdminNav.map(renderSuperAdminItem)}
          </ul>
        </div>
      </aside>

      {/* Main Content */}
      <div
        className={cn(
          'pt-[44px] transition-all duration-300',
          !isMobile && 'ml-16'
        )}
      >
        {children}
      </div>
    </div>
  );
};

export default ResponsiveSidebar;
