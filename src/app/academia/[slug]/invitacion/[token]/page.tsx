import { Suspense } from 'react';

import { notFound } from 'next/navigation';

import { AceptarInvitacion } from '~/components/academy/AceptarInvitacion';
import { academiaPorSlug } from '~/server/academy/academias';
import { invitacionVigente } from '~/server/academy/invitaciones';
import { esRolAcademia, ETIQUETA_ROL } from '~/server/academy/usuarios';

// <slug>.artiefy.com/invitacion/<token> — invitación de un solo uso que
// vence a las 72 horas (2.4).

type Props = { params: Promise<{ slug: string; token: string }> };

export default function InvitacionPage({ params }: Props) {
  return (
    <Suspense>
      <Invitacion params={params} />
    </Suspense>
  );
}

async function Invitacion({ params }: Props) {
  const { slug, token } = await params;
  const academia = await academiaPorSlug(slug);
  if (!academia) notFound();
  const inv = await invitacionVigente(academia.id, token);
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-14">
      <p className="text-sm font-semibold opacity-70">{academia.nombre}</p>
      {inv && esRolAcademia(inv.rol) ? (
        <>
          <h1 className="mt-1 text-2xl font-bold">Hola, {inv.nombre}</h1>
          <p className="mt-2 opacity-80">
            Te invitaron como <strong>{ETIQUETA_ROL[inv.rol]}</strong> con el
            correo <strong>{inv.email}</strong>.
          </p>
          <AceptarInvitacion slug={academia.slug} token={token} />
        </>
      ) : (
        <>
          <h1 className="mt-1 text-2xl font-bold">Invitación no válida</h1>
          <p className="mt-2 opacity-80">
            Este enlace ya se usó o venció (dura 72 horas). Pide una nueva
            invitación a la academia.
          </p>
        </>
      )}
    </main>
  );
}
