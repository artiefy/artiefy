import { Suspense } from 'react';

import { ConfiguracionAcademiaForm } from '~/components/academy/ConfiguracionAcademiaForm';

import { PanelDeRol } from '../../../_components/PanelDeRol';

// <slug>.artiefy.com/dashboard/super-admin/configuracion/academica — configuración
// institucional (notas, mora, periodos, datos personales, contacto).

type Props = { params: Promise<{ slug: string }> };

export default function ConfiguracionPage({ params }: Props) {
  return (
    <Suspense>
      <PanelDeRol
        params={params}
        rol="super-admin"
        saludo={false}
        render={({ academia }) => (
          <ConfiguracionAcademiaForm slug={academia.slug} />
        )}
      />
    </Suspense>
  );
}
