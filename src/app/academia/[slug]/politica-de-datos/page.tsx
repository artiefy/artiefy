import { Suspense } from 'react';

import { notFound } from 'next/navigation';

import { FormularioSolicitudDatos } from '~/components/academy/FormularioSolicitudDatos';
import { academiaPorSlug } from '~/server/academy/academias';
import { obtenerConfiguracion } from '~/server/academy/configuracion';

// <slug>.artiefy.com/politica-de-datos — política de tratamiento de datos
// personales de la academia (Ley 1581 de 2012, requisito 7.2), pública.

type Props = { params: Promise<{ slug: string }> };

export default function PoliticaDatosPage({ params }: Props) {
  return (
    <Suspense>
      <Politica params={params} />
    </Suspense>
  );
}

async function Politica({ params }: Props) {
  const academia = await academiaPorSlug((await params).slug);
  if (!academia) notFound();
  const config = await obtenerConfiguracion(academia.id);
  const contacto = [
    config.contactoEmail,
    config.contactoTelefono,
    config.contactoDireccion,
  ].filter(Boolean);

  return (
    <main className="mx-auto max-w-3xl px-4 py-14">
      <p className="text-sm font-semibold opacity-70">{academia.nombre}</p>
      <h1 className="mt-1 text-3xl font-bold">
        Política de tratamiento de datos personales
      </h1>
      <p className="mt-1 text-sm opacity-60">
        Versión {config.politicaVersion}
      </p>
      {config.politicaDatos ? (
        <div className="mt-6 text-sm leading-relaxed whitespace-pre-line">
          {config.politicaDatos}
        </div>
      ) : (
        <p className="mt-6 opacity-70">
          La academia aún no ha publicado su política. Para consultas sobre tus
          datos personales comunícate con ella.
        </p>
      )}
      <section className="mt-8 rounded-xl border border-current/15 p-4 text-sm">
        <h2 className="font-semibold">Consultas y reclamos</h2>
        <p className="mt-1 opacity-80">
          Como titular puedes conocer, actualizar, rectificar y pedir la
          supresión de tus datos. Las consultas se responden en máximo 10 días
          hábiles y los reclamos en máximo 15 días hábiles.
        </p>
        {contacto.length > 0 && (
          <p className="mt-2 font-medium">{contacto.join(' · ')}</p>
        )}
        {/* 7.3: la solicitud queda radicada con su fecha límite. */}
        <FormularioSolicitudDatos slug={academia.slug} />
      </section>
    </main>
  );
}
