import { type ComponentType, useId } from 'react';

interface ActionCardProps {
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' }>;
  title: string;
  /** Lets a form inside name itself after the card heading. */
  titleId?: string;
  children: React.ReactNode;
}

/** Shared frame of the cards Artie attaches under a reply. */
export function ActionCard({
  icon: Icon,
  title,
  titleId,
  children,
}: ActionCardProps) {
  const generatedId = useId();
  const headingId = titleId ?? generatedId;

  return (
    <section
      aria-labelledby={headingId}
      className="
        mt-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4
        shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]
      "
    >
      <h4
        id={headingId}
        className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground"
      >
        <span
          className="
            flex size-7 shrink-0 items-center justify-center rounded-lg
            bg-primary/15
          "
        >
          <Icon aria-hidden="true" className="size-3.5 text-primary" />
        </span>
        {title}
      </h4>
      {children}
    </section>
  );
}
