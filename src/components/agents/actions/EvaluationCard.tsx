import { Gauge } from 'lucide-react';

import { ActionCard } from './ActionCard';

import type { ArtieAction, ArtieTrafficLight } from '~/lib/agents/artieActions';

type EvaluationAction = Extract<ArtieAction, { type: 'mostrar_evaluacion' }>;

/** Colour plus a written word, so the verdict never rests on colour alone. */
const TRAFFIC_LIGHTS: Record<
  ArtieTrafficLight,
  { label: string; dotClass: string; textClass: string }
> = {
  verde: {
    label: 'Verde',
    dotClass: 'bg-emerald-400',
    textClass: 'text-emerald-300',
  },
  amarillo: {
    label: 'Amarillo',
    dotClass: 'bg-amber-400',
    textClass: 'text-amber-300',
  },
  rojo: { label: 'Rojo', dotClass: 'bg-rose-500', textClass: 'text-rose-300' },
};

/**
 * Artie's read of an idea: a traffic light per criterion with its reason,
 * then the one thing to validate and what to do in the next 48 hours. No
 * scores or percentages on purpose.
 */
export function EvaluationCard({ action }: { action: EvaluationAction }) {
  return (
    <ActionCard icon={Gauge} title="Evaluación de tu idea">
      {action.criterios.length > 0 ? (
        <ul className="space-y-2.5">
          {action.criterios.map((criterion) => {
            const light = TRAFFIC_LIGHTS[criterion.semaforo];
            return (
              <li key={criterion.nombre} className="flex gap-2.5">
                <span
                  aria-hidden="true"
                  className={`mt-1.5 size-2.5 shrink-0 rounded-full ${light.dotClass}`}
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">
                    {criterion.nombre}{' '}
                    <span
                      className={`text-[10px] font-semibold uppercase ${light.textClass}`}
                    >
                      <span className="sr-only">Semáforo: </span>
                      {light.label}
                    </span>
                  </p>
                  {criterion.razon ? (
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {criterion.razon}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}

      <div className="mt-4 space-y-3 text-xs">
        {action.por_validar ? (
          <EvaluationBlock title="Lo más importante por validar">
            {action.por_validar}
          </EvaluationBlock>
        ) : null}
        {action.accion_48h ? (
          <EvaluationBlock title="Tu acción para las próximas 48 horas">
            {action.accion_48h}
          </EvaluationBlock>
        ) : null}
        {action.version_enfocada ? (
          <EvaluationBlock title="Versión enfocada">
            {action.version_enfocada}
          </EvaluationBlock>
        ) : null}
      </div>
    </ActionCard>
  );
}

function EvaluationBlock({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
      <p className="mb-1 font-semibold text-foreground">{title}</p>
      <p className="leading-relaxed text-muted-foreground">{children}</p>
    </div>
  );
}
