import { Suspense } from 'react';

import { CorreoAcademia } from '~/components/academy/CorreoAcademia';

import { PanelDeRol } from '../../../_components/PanelDeRol';

// <slug>.artiefy.com/dashboard/super-admin/configuracion/correo

type Props = { params: Promise<{ slug: string }> };

export default function ConfiguracionCorreoPage({ params }: Props) {
  return (
    <Suspense>
      <PanelDeRol
        params={params}
        rol="super-admin"
        saludo={false}
        render={({ academia }) => (
          <CorreoAcademia
            slug={academia.slug}
            nombreAcademia={academia.nombre}
            sinBorde
          />
        )}
      />
    </Suspense>
  );
}
