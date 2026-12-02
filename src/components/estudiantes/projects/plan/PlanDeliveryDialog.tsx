'use client';

import { useId, useState } from 'react';

import * as DialogPrimitive from '@radix-ui/react-dialog';
import {
  CircleAlert,
  CircleCheck,
  Clock,
  Download,
  FileUp,
  Link2,
  Loader2,
  PenLine,
  XIcon,
} from 'lucide-react';

import { DialogOverlay } from '~/components/estudiantes/ui/dialog';
import {
  getGuidedSubmissionFileError,
  GUIDED_SUBMISSION_FILE_ACCEPT,
} from '~/lib/guidedActivitySubmissions';
import { formatPlanDateTime } from '~/lib/projects/planDates';
import {
  checkPlanDelivery,
  PLAN_DELIVERY_LIMITS,
  type PlanDeliveryResponse,
} from '~/lib/projects/planDelivery';

import type { PlanActivityView } from '~/lib/projects/projectPlanView';

export type PlanDeliveryPanel = {
  mode: 'deliver' | 'view';
  activity: PlanActivityView;
} | null;

interface PlanDeliveryDialogProps {
  projectId: number;
  panel: PlanDeliveryPanel;
  onClose: () => void;
  /** Runs once a deliverable is saved, so the page reads the plan again. */
  onDelivered: () => void;
}

const primaryButtonClass = `
  inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary
  px-4 text-sm font-semibold text-slate-950 transition-colors
  hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-70
  focus-visible:outline-2 focus-visible:outline-offset-2
  focus-visible:outline-primary
`;

const secondaryButtonClass = `
  inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm
  font-medium text-muted-foreground transition-colors
  hover:bg-white/[0.06] hover:text-foreground
  focus-visible:outline-2 focus-visible:outline-offset-2
  focus-visible:outline-primary
`;

const fieldClass = `
  w-full rounded-lg border border-border/60 bg-background/60 px-3 py-2
  text-sm text-foreground placeholder:text-muted-foreground/70
  focus-visible:border-primary focus-visible:outline-2
  focus-visible:outline-offset-0 focus-visible:outline-primary/40
`;

const deliveryHref = (projectId: number, activityId: number) =>
  `/api/projects/${projectId}/activities/${activityId}/plan-delivery`;

/**
 * Panel to hand in an activity of a project created by Artie (S7), with the
 * expected result beside the form, and the read-only view of a deliverable
 * already approved.
 */
export function PlanDeliveryDialog({
  projectId,
  panel,
  onClose,
  onDelivered,
}: PlanDeliveryDialogProps) {
  return (
    <DialogPrimitive.Root
      open={panel !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogPrimitive.Portal>
        <DialogOverlay />
        <DialogPrimitive.Content
          className="
            fixed top-1/2 left-1/2 z-[100011] flex max-h-[min(90dvh,48rem)]
            w-[calc(100%-2rem)] max-w-3xl -translate-1/2
            flex-col overflow-hidden rounded-xl border border-border/60
            bg-background shadow-2xl
            data-[state=closed]:animate-out data-[state=closed]:fade-out-0
            data-[state=open]:animate-in data-[state=open]:fade-in-0
          "
        >
          {panel ? (
            <>
              <div className="flex items-start justify-between gap-4 border-b border-border/50 px-5 py-4">
                <div className="min-w-0">
                  <DialogPrimitive.Title className="text-lg font-semibold text-foreground">
                    {panel.mode === 'deliver'
                      ? 'Entregar actividad'
                      : 'Entrega aprobada'}
                  </DialogPrimitive.Title>
                  <DialogPrimitive.Description className="mt-1 text-sm text-muted-foreground">
                    {panel.activity.number} · {panel.activity.title}
                  </DialogPrimitive.Description>
                </div>
                <DialogPrimitive.Close
                  className="
                    -mt-1 -mr-1 rounded-md p-1.5 text-muted-foreground
                    transition-colors hover:bg-white/[0.06] hover:text-foreground
                    focus-visible:outline-2 focus-visible:outline-primary
                  "
                >
                  <XIcon aria-hidden="true" className="size-4" />
                  <span className="sr-only">Cerrar</span>
                </DialogPrimitive.Close>
              </div>

              <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto p-5 md:grid-cols-[minmax(0,1fr)_15rem]">
                <aside className="md:order-2">
                  <div className="rounded-lg border border-primary/25 bg-primary/10 p-3 md:sticky md:top-0">
                    <h3 className="text-xs font-semibold text-primary">
                      Resultado esperado
                    </h3>
                    <p className="mt-1 text-sm leading-relaxed text-foreground">
                      {panel.activity.expectedResult ||
                        'Esta actividad no tiene un resultado esperado escrito.'}
                    </p>
                  </div>
                </aside>
                <div className="min-w-0 md:order-1">
                  {panel.mode === 'deliver' ? (
                    <DeliverForm
                      key={panel.activity.id}
                      projectId={projectId}
                      activity={panel.activity}
                      onClose={onClose}
                      onDelivered={onDelivered}
                    />
                  ) : (
                    <DeliveryDetails
                      projectId={projectId}
                      activity={panel.activity}
                    />
                  )}
                </div>
              </div>
            </>
          ) : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

type DeliveryMode = 'texto' | 'archivo' | 'enlace';

const MODES: { value: DeliveryMode; label: string; icon: typeof PenLine }[] = [
  { value: 'texto', label: 'Escribir', icon: PenLine },
  { value: 'archivo', label: 'Subir archivo', icon: FileUp },
  { value: 'enlace', label: 'Pegar enlace', icon: Link2 },
];

type Outcome = {
  reviewStatus: 'pendiente' | 'aprobada' | 'rechazada';
  feedback: string | null;
};

function DeliverForm({
  projectId,
  activity,
  onClose,
  onDelivered,
}: {
  projectId: number;
  activity: PlanActivityView;
  onClose: () => void;
  onDelivered: () => void;
}) {
  const formId = useId();
  const [mode, setMode] = useState<DeliveryMode>(
    activity.delivery?.source === 'enlace' ||
      activity.delivery?.source === 'archivo'
      ? activity.delivery.source
      : 'texto'
  );
  const [text, setText] = useState(activity.delivery?.contentText ?? '');
  const [url, setUrl] = useState(activity.delivery?.linkUrl ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const findError = (): string | null => {
    if (mode === 'texto' && !text.trim()) return 'Escribe tu entrega.';
    if (mode === 'enlace' && !url.trim())
      return 'Pega el enlace de tu entrega.';
    if (mode === 'archivo') {
      if (!file) return 'Elige el archivo que vas a entregar.';
      if (file.size > PLAN_DELIVERY_LIMITS.maxFileSizeBytes) {
        return 'El archivo puede pesar hasta 4 MB.';
      }
      const fileError = getGuidedSubmissionFileError(file);
      if (fileError) return fileError;
    }
    const check = checkPlanDelivery({
      text,
      url: mode === 'enlace' ? url : '',
      hasFile: mode === 'archivo' && file !== null,
    });
    return check.ok ? null : check.error;
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const problem = findError();
    if (problem) {
      setError(problem);
      return;
    }

    const body = new FormData();
    body.set('text', text);
    if (mode === 'enlace') body.set('url', url);
    if (mode === 'archivo' && file) body.set('file', file);

    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch(deliveryHref(projectId, activity.id), {
        method: 'POST',
        body,
      });
      const data = (await response
        .json()
        .catch(() => null)) as PlanDeliveryResponse | null;
      if (!data?.ok) {
        setError(
          data?.error ?? 'No se pudo enviar la entrega. Intenta de nuevo.'
        );
        return;
      }
      setOutcome({ reviewStatus: data.reviewStatus, feedback: data.feedback });
      onDelivered();
    } catch {
      setError('No se pudo enviar la entrega. Revisa tu conexión.');
    } finally {
      setSubmitting(false);
    }
  };

  if (outcome) {
    return (
      <ReviewOutcome
        outcome={outcome}
        onClose={onClose}
        onRetry={() => setOutcome(null)}
      />
    );
  }

  const noteLabel = mode === 'texto' ? 'Tu entrega' : 'Nota para el Coach';
  const noteHint =
    mode === 'archivo'
      ? 'Opcional. El Coach lee imágenes, TXT y CSV; de un PDF o un documento de Office solo ve el nombre, así que cuéntale qué contiene.'
      : mode === 'enlace'
        ? 'Opcional. El Coach no puede abrir enlaces: cuéntale qué hay en este.'
        : 'Escribe el resultado completo, como lo entregarías.';

  return (
    <form onSubmit={handleSubmit} noValidate>
      <fieldset disabled={submitting} className="space-y-4">
        <fieldset>
          <legend className="text-sm font-medium text-foreground">
            Cómo vas a entregar
          </legend>
          <div className="mt-2 grid grid-cols-3 gap-1 rounded-lg bg-white/[0.04] p-1">
            {MODES.map(({ value, label, icon: Icon }) => (
              <label
                key={value}
                className="
                  flex cursor-pointer items-center justify-center gap-1.5
                  rounded-md p-2 text-xs font-medium text-muted-foreground
                  transition-colors
                  hover:text-foreground has-[:checked]:bg-primary/15
                  has-[:checked]:text-primary
                  has-[:focus-visible]:outline-2
                  has-[:focus-visible]:outline-primary sm:text-sm
                "
              >
                <input
                  type="radio"
                  name={`${formId}-mode`}
                  value={value}
                  checked={mode === value}
                  onChange={() => {
                    setMode(value);
                    setError(null);
                  }}
                  className="sr-only"
                />
                <Icon aria-hidden="true" className="size-4 shrink-0" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        {mode === 'archivo' ? (
          <div>
            <label
              htmlFor={`${formId}-file`}
              className="text-sm font-medium text-foreground"
            >
              Archivo
            </label>
            <input
              id={`${formId}-file`}
              type="file"
              accept={GUIDED_SUBMISSION_FILE_ACCEPT}
              aria-describedby={`${formId}-file-hint`}
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setError(null);
              }}
              className="
                mt-1.5 block w-full text-sm text-muted-foreground
                file:mr-3 file:rounded-md file:border-0 file:bg-white/[0.08]
                file:px-3 file:py-2 file:text-sm file:font-medium
                file:text-foreground hover:file:bg-white/[0.12]
              "
            />
            <p
              id={`${formId}-file-hint`}
              className="mt-1 text-xs text-muted-foreground"
            >
              PDF, Word, Excel, PowerPoint, TXT, CSV, JPG, PNG, WEBP o ZIP,
              hasta 4 MB.
            </p>
          </div>
        ) : null}

        {mode === 'enlace' ? (
          <div>
            <label
              htmlFor={`${formId}-url`}
              className="text-sm font-medium text-foreground"
            >
              Enlace
            </label>
            <input
              id={`${formId}-url`}
              type="url"
              inputMode="url"
              autoComplete="url"
              placeholder="https://"
              value={url}
              onChange={(event) => {
                setUrl(event.target.value);
                setError(null);
              }}
              className={`${fieldClass} mt-1.5`}
            />
          </div>
        ) : null}

        <div>
          <label
            htmlFor={`${formId}-text`}
            className="text-sm font-medium text-foreground"
          >
            {noteLabel}
          </label>
          <textarea
            id={`${formId}-text`}
            rows={mode === 'texto' ? 8 : 3}
            maxLength={PLAN_DELIVERY_LIMITS.maxTextLength}
            aria-describedby={`${formId}-text-hint`}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setError(null);
            }}
            className={`${fieldClass} mt-1.5 resize-y leading-relaxed`}
          />
          <p
            id={`${formId}-text-hint`}
            className="mt-1 text-xs text-muted-foreground"
          >
            {noteHint}
          </p>
        </div>

        <div id={`${formId}-status`} role="status" aria-live="polite">
          {error ? (
            <p className="flex items-start gap-2 rounded-lg bg-red-500/10 p-2.5 text-sm text-red-200">
              <CircleAlert
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0"
              />
              {error}
            </p>
          ) : submitting ? (
            <p className="text-sm text-muted-foreground">
              El Coach está revisando tu entrega. Puede tardar unos segundos.
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <DialogPrimitive.Close type="button" className={secondaryButtonClass}>
            Cancelar
          </DialogPrimitive.Close>
          <button type="submit" className={primaryButtonClass}>
            {submitting ? (
              <Loader2
                aria-hidden="true"
                className="size-4 animate-spin motion-reduce:animate-none"
              />
            ) : null}
            {submitting ? 'Revisando…' : 'Entregar'}
          </button>
        </div>
      </fieldset>
    </form>
  );
}

function ReviewOutcome({
  outcome,
  onClose,
  onRetry,
}: {
  outcome: Outcome;
  onClose: () => void;
  onRetry: () => void;
}) {
  const view =
    outcome.reviewStatus === 'aprobada'
      ? {
          icon: CircleCheck,
          tone: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
          title: 'Actividad completada',
        }
      : outcome.reviewStatus === 'rechazada'
        ? {
            icon: CircleAlert,
            tone: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
            title: 'A tu entrega le falta algo',
          }
        : {
            icon: Clock,
            tone: 'border-border/60 bg-white/[0.04] text-foreground',
            title: 'Entrega guardada',
          };
  const Icon = view.icon;

  return (
    <div role="status" aria-live="polite" className="space-y-4">
      <div className={`rounded-lg border p-4 ${view.tone}`}>
        <p className="flex items-center gap-2 font-semibold">
          <Icon aria-hidden="true" className="size-5 shrink-0" />
          {view.title}
        </p>
        <p className="mt-2 text-sm leading-relaxed text-foreground">
          {outcome.feedback ??
            'El Coach no pudo revisarla ahora. Vuelve a entregarla en unos minutos para que la revise.'}
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {outcome.reviewStatus === 'rechazada' ? (
          <>
            <button
              type="button"
              onClick={onClose}
              className={secondaryButtonClass}
            >
              Cerrar
            </button>
            <button
              type="button"
              onClick={onRetry}
              className={primaryButtonClass}
            >
              Corregir entrega
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className={primaryButtonClass}
          >
            {outcome.reviewStatus === 'aprobada' ? 'Seguir' : 'Cerrar'}
          </button>
        )}
      </div>
    </div>
  );
}

/** Only http(s) links are rendered as links; anything else stays text. */
function isWebUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === 'https:' || protocol === 'http:';
  } catch {
    return false;
  }
}

function DeliveryDetails({
  projectId,
  activity,
}: {
  projectId: number;
  activity: PlanActivityView;
}) {
  const delivery = activity.delivery;
  if (!delivery) {
    return (
      <p className="text-sm text-muted-foreground">
        Esta actividad no tiene entrega guardada.
      </p>
    );
  }
  const submitted = delivery.submittedAt
    ? formatPlanDateTime(delivery.submittedAt)
    : '';

  return (
    <div className="space-y-4 text-sm">
      {submitted ? (
        <p className="text-xs text-muted-foreground">
          Entregada el {submitted}
        </p>
      ) : null}
      {delivery.contentText ? (
        <p className="leading-relaxed whitespace-pre-line text-foreground">
          {delivery.contentText}
        </p>
      ) : null}
      {delivery.linkUrl && isWebUrl(delivery.linkUrl) ? (
        <a
          href={delivery.linkUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 break-all text-primary underline-offset-4 hover:underline"
        >
          <Link2 aria-hidden="true" className="size-4 shrink-0" />
          {delivery.linkUrl}
        </a>
      ) : null}
      {delivery.fileName ? (
        <a
          href={deliveryHref(projectId, activity.id)}
          className="flex items-center gap-2 break-all text-primary underline-offset-4 hover:underline"
        >
          <Download aria-hidden="true" className="size-4 shrink-0" />
          Descargar {delivery.fileName}
        </a>
      ) : null}
      {delivery.feedback ? (
        <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-3">
          <h3 className="text-xs font-semibold text-emerald-300">
            Revisión del Coach
          </h3>
          <p className="mt-1 leading-relaxed text-foreground">
            {delivery.feedback}
          </p>
        </div>
      ) : null}
    </div>
  );
}
