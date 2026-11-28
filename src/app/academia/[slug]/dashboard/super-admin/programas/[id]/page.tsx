import { Suspense } from 'react';

import { ProgramaDetalleAcademia } from '~/components/academy/ProgramaDetalleAcademia';

import { PanelDeRol } from '../../../_components/PanelDeRol';

// <slug>.artiefy.com/dashboard/super-admin/programas/[id] — detalle del
// programa con sus materias (como el de Artiefy).

type Props = { params: Promise<{ slug: string; id: string }> };

export default function ProgramaDetallePage({ params }: Props) {
  return (
    <Suspense>
      <PanelDeRol
        params={params}
        rol="super-admin"
        saludo={false}
        render={({ academia }) => (
          <Detalle slug={academia.slug} params={params} />
        )}
      />
    </Suspense>
  );
}

async function Detalle({
  slug,
  params,
}: {
  slug: string;
  params: Props['params'];
}) {
  const { id } = await params;
  return <ProgramaDetalleAcademia slug={slug} programaId={Number(id)} />;
}
