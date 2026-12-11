'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { CobroAcademia } from './seccion/CobroAcademia';
import { ConfigPayuAcademia } from './seccion/PagosEnLineaAcademia';
import { RecordatoriosWhatsappAcademia } from './seccion/RecordatoriosWhatsappAcademia';
import { SeguridadAcademia } from './seccion/SeguridadAcademia';
import { AjustesFormularioAcademia } from './AjustesFormularioAcademia';
import { ConfiguracionAcademiaForm } from './ConfiguracionAcademiaForm';
import { CorreoAcademia } from './CorreoAcademia';
import {
  ConfiguracionesAcademia,
  type DatosAcademiaInicio,
} from './InicioSuperAdminAcademia';
import { LogosAcademia } from './LogosAcademia';

import type { Route } from 'next';

// Inicio del super-admin de una academia: dos pestañas. "Datos de la
// academia" (datos y colores) y "Configuración" (el resto de ajustes, que ya
// no van en el menú lateral). ?tab=configuracion&sec=correo abre una sección.

const SECCIONES = [
  ['correo', 'Correo'],
  ['logos', 'Logo, favicon e isotipo'],
  ['formulario', 'Formulario de inscripción'],
  ['academica', 'Configuración académica'],
  ['cobro', 'Cobros, mora y retiros'],
  ['seguridad', 'Seguridad de acceso'],
  ['payu', 'Pagos en línea (PayU)'],
] as const;

type Seccion = (typeof SECCIONES)[number][0];

const pestana = (activa: boolean) =>
  `rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
    activa
      ? 'bg-[var(--ac-primario)] text-[var(--ac-primario-texto)]'
      : 'text-white/70 hover:bg-white/10 hover:text-white'
  }`;

export function PestanasInicioAcademia({
  academia,
  nombre,
  logoKey,
}: {
  academia: DatosAcademiaInicio;
  nombre: string;
  logoKey: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const tab = params.get('tab') === 'configuracion' ? 'configuracion' : 'datos';
  const sec: Seccion =
    SECCIONES.find(([s]) => s === params.get('sec'))?.[0] ?? 'correo';

  const ir = (t: string, s?: Seccion) => {
    const q = new URLSearchParams();
    if (t === 'configuracion') {
      q.set('tab', t);
      q.set('sec', s ?? sec);
    }
    const qs = q.toString();
    router.replace(`${pathname}${qs ? `?${qs}` : ''}` as Route, {
      scroll: false,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 border-b border-[var(--ac-borde)] pb-3">
        <button
          type="button"
          onClick={() => ir('datos')}
          className={pestana(tab === 'datos')}
        >
          Datos de la academia
        </button>
        <button
          type="button"
          onClick={() => ir('configuracion')}
          className={pestana(tab === 'configuracion')}
        >
          Configuración
        </button>
      </div>

      {tab === 'datos' ? (
        <ConfiguracionesAcademia academia={academia} seccion="todo" />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
          <nav className="flex gap-1 overflow-x-auto lg:flex-col">
            {SECCIONES.map(([s, texto]) => (
              <button
                key={s}
                type="button"
                onClick={() => ir('configuracion', s)}
                className={`shrink-0 rounded-xl px-3 py-2 text-left text-sm transition-colors ${
                  sec === s
                    ? 'bg-[var(--ac-primario)]/15 font-semibold text-[var(--ac-primario)]'
                    : 'text-white/70 hover:bg-white/5 hover:text-white'
                }`}
              >
                {texto}
              </button>
            ))}
          </nav>
          <div className="min-w-0">
            {sec === 'correo' && (
              <CorreoAcademia
                slug={academia.slug}
                nombreAcademia={nombre}
                sinBorde
              />
            )}
            {sec === 'logos' && (
              <LogosAcademia slug={academia.slug} logoKey={logoKey} />
            )}
            {sec === 'formulario' && (
              <AjustesFormularioAcademia slug={academia.slug} sinBorde />
            )}
            {sec === 'academica' && (
              <>
                <ConfiguracionAcademiaForm slug={academia.slug} />
                <RecordatoriosWhatsappAcademia slug={academia.slug} />
              </>
            )}
            {sec === 'cobro' && <CobroAcademia slug={academia.slug} />}
            {sec === 'seguridad' && <SeguridadAcademia slug={academia.slug} />}
            {sec === 'payu' && <ConfigPayuAcademia slug={academia.slug} />}
          </div>
        </div>
      )}
    </div>
  );
}
