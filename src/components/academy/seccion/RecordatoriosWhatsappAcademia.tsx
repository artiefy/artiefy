'use client';

import { useState } from 'react';

import { Loader2, Save } from 'lucide-react';
import { toast } from 'sonner';

import { enviar, EstadoCarga, estilos, useDatosAcademia } from './comun';

// Canal WhatsApp de los recordatorios de cobro (5.3). Meta solo deja escribir
// a quien no ha hablado en 24 h con una plantilla aprobada, así que la
// academia indica cuál usar. Va con la casilla "Recordatorios automáticos".

interface Config {
  activo: boolean;
  plantilla: string;
  idioma: string;
  disponible: boolean;
}

export function RecordatoriosWhatsappAcademia({ slug }: { slug: string }) {
  const api = `/api/academia/${slug}/recordatorios-whatsapp`;
  const { data, error, isLoading, sqlPendiente, mutate } =
    useDatosAcademia<Config>(api);
  return (
    <section className="mx-auto mt-8 max-w-3xl">
      <h2 className="text-lg font-semibold text-[var(--ac-primario)]">
        Recordatorios por WhatsApp
      </h2>
      <p className="mt-1 text-sm text-white/60">
        Además del correo, el recordatorio de cada cuota se envía al celular del
        estudiante (o de su acudiente) con una plantilla aprobada en Meta. Solo
        funciona con los recordatorios automáticos activados.
      </p>
      <div className="mt-4">
        {!data || !data.disponible ? (
          <EstadoCarga
            cargando={isLoading}
            error={error}
            sqlPendiente={sqlPendiente || data?.disponible === false}
            script="academy_whatsapp.sql"
          />
        ) : (
          <Formulario
            key={JSON.stringify(data)}
            api={api}
            config={data}
            onSaved={async (c) => {
              await mutate(c, { revalidate: false });
            }}
          />
        )}
      </div>
    </section>
  );
}

function Formulario({
  api,
  config,
  onSaved,
}: {
  api: string;
  config: Config;
  onSaved: (c: Config) => Promise<void>;
}) {
  const [activo, setActivo] = useState(config.activo);
  const [plantilla, setPlantilla] = useState(config.plantilla);
  const [idioma, setIdioma] = useState(config.idioma || 'es');
  const [guardando, setGuardando] = useState(false);

  const guardar = async () => {
    setGuardando(true);
    try {
      const c = (await enviar(api, 'PUT', {
        activo,
        plantilla,
        idioma,
      })) as unknown as Config;
      toast.success('Recordatorios por WhatsApp guardados');
      await onSaved(c);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className={`${estilos.tarjeta} space-y-3`}>
      <label className="flex items-center gap-2 text-sm text-white/80">
        <input
          type="checkbox"
          checked={activo}
          onChange={(e) => setActivo(e.target.checked)}
        />
        Enviar también por WhatsApp
      </label>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block sm:col-span-2">
          <span className={estilos.etiqueta}>
            Nombre de la plantilla en Meta
          </span>
          <input
            value={plantilla}
            onChange={(e) => setPlantilla(e.target.value)}
            placeholder="recordatorio_cuota"
            className={estilos.campo}
          />
        </label>
        <label className="block">
          <span className={estilos.etiqueta}>Idioma</span>
          <input
            value={idioma}
            onChange={(e) => setIdioma(e.target.value)}
            placeholder="es"
            className={estilos.campo}
          />
        </label>
      </div>
      <p className="text-xs text-white/50">
        La plantilla debe tener tres variables, en este orden: {'{{1}}'} nombre
        del estudiante, {'{{2}}'} el mensaje de la cuota (valor y fecha) y{' '}
        {'{{3}}'} el enlace al estado de cuenta, donde puede pagar en línea. Los
        celulares colombianos de 10 dígitos se envían con el 57. Si Meta rechaza
        un envío, queda como fallido en el historial del estudiante y no se
        manda ningún otro mensaje en su lugar.
      </p>
      <button
        type="button"
        onClick={() => void guardar()}
        disabled={guardando}
        className={estilos.boton}
      >
        {guardando ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <Save className="size-4" />
        )}
        Guardar
      </button>
    </div>
  );
}
