import { Suspense } from 'react';

import { ConceptosCobroAcademia } from '~/components/academy/seccion/ConceptosCobroAcademia';

import { PanelDeRol } from '../../../_components/PanelDeRol';

// <slug>.artiefy.com/dashboard/super-admin/finanzas/conceptos — catálogo de
// conceptos de cobro por programa y periodo, con IVA (4.1).

type Props = { params: Promise<{ slug: string }> };

export default function ConceptosPage({ params }: Props) {
  return (
    <Suspense>
      <PanelDeRol
        params={params}
        rol="super-admin"
        saludo={false}
        render={({ academia }) => (
          <ConceptosCobroAcademia slug={academia.slug} />
        )}
      />
    </Suspense>
  );
}
