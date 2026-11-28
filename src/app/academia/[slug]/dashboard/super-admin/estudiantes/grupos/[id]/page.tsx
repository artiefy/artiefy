import { Suspense } from 'react';

import { PlanillaGrupoAcademia } from '~/components/academy/PlanillaGrupoAcademia';

import { PanelDeRol } from '../../../../_components/PanelDeRol';

// <slug>.artiefy.com/dashboard/super-admin/estudiantes/grupos/[id] —
// planilla de asistencia del grupo (como la de Artiefy).

type Props = { params: Promise<{ slug: string; id: string }> };

export default function PlanillaGrupoPage({ params }: Props) {
  return (
    <Suspense>
      <PanelDeRol
        params={params}
        rol="super-admin"
        saludo={false}
        anchoCompleto
        render={({ academia }) => (
          <Planilla slug={academia.slug} params={params} />
        )}
      />
    </Suspense>
  );
}

async function Planilla({
  slug,
  params,
}: {
  slug: string;
  params: Props['params'];
}) {
  const { id } = await params;
  return <PlanillaGrupoAcademia slug={slug} grupoId={Number(id)} />;
}
