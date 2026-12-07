import { Suspense } from 'react';

import { AjustesFormularioAcademia } from '~/components/academy/AjustesFormularioAcademia';

import { PanelDeRol } from '../../../_components/PanelDeRol';

// <slug>.artiefy.com/dashboard/super-admin/configuracion/formulario —
// favicon y ajustes del formulario de inscripción.

type Props = { params: Promise<{ slug: string }> };

export default function ConfiguracionFormularioPage({ params }: Props) {
  return (
    <Suspense>
      <PanelDeRol
        params={params}
        rol="super-admin"
        saludo={false}
        render={({ academia }) => (
          <AjustesFormularioAcademia slug={academia.slug} sinBorde />
        )}
      />
    </Suspense>
  );
}
