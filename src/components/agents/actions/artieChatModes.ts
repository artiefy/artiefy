import { GraduationCap, type LucideIcon, WandSparkles } from 'lucide-react';
import type { ArtieChatMode } from '~/lib/agents/artieActions';

export interface ArtieChatModeOption {
  id: ArtieChatMode;
  label: string;
  description: string;
  icon: LucideIcon;
}

/** The two ways Artie can work with the person, worded as Artie's prompt. */
export const ARTIE_CHAT_MODES: readonly ArtieChatModeOption[] = [
  {
    id: 'guided',
    label: 'Guiado',
    description: 'Artie pregunta y tú construyes.',
    icon: GraduationCap,
  },
  {
    id: 'copilot',
    label: 'Copiloto',
    description: 'Artie propone y tú decides.',
    icon: WandSparkles,
  },
];

export const ARTIE_MODE_LABELS: Record<ArtieChatMode, string> = {
  guided: 'Guiado',
  copilot: 'Copiloto',
};

/** The draft's own label for a chat mode. */
export const toDraftMode = (mode: ArtieChatMode): 'Guiado' | 'Copiloto' =>
  mode === 'copilot' ? 'Copiloto' : 'Guiado';

/** The chat mode a draft carries, or the fallback when it has none. */
export const fromDraftMode = (
  modo: string | undefined | null,
  fallback: ArtieChatMode | null
): ArtieChatMode =>
  modo === 'Copiloto'
    ? 'copilot'
    : modo === 'Guiado'
      ? 'guided'
      : (fallback ?? 'guided');
