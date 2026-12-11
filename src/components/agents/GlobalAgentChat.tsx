'use client';

import { useSyncExternalStore } from 'react';

import { usePathname } from 'next/navigation';

import { slugAcademiaDesdeHost } from '~/lib/academy/host';

import { AgentChatWidget } from './AgentChatWidget';

/** Routes that mount their own widget with project context. */
const GUIDED_PROJECT_DETAIL = /^\/estudiantes\/proyectos-guiados\/[^/]+$/;
const USER_PROJECT_WORKSPACE = /^\/estudiantes\/proyectos\/[^/]+\/trabajar$/;

// El host no cambia durante la visita: no hay a qué suscribirse.
const sinSuscripcion = () => () => undefined;
const enAcademia = () => slugAcademiaDesdeHost(window.location.host) !== null;

/**
 * Mounts the agent chat launcher on every route. Routes that can supply richer
 * context render their own <AgentChatWidget> instead, so this one steps aside
 * to avoid two floating launchers in the same corner. Academies
 * (<slug>.artiefy.com) don't get Artiefy's agent chat.
 */
export function GlobalAgentChat() {
  const pathname = usePathname();
  const esAcademia = useSyncExternalStore(
    sinSuscripcion,
    enAcademia,
    () => false
  );

  if (
    esAcademia ||
    (pathname &&
      (GUIDED_PROJECT_DETAIL.test(pathname) ||
        USER_PROJECT_WORKSPACE.test(pathname)))
  ) {
    return null;
  }

  return <AgentChatWidget />;
}

export default GlobalAgentChat;
