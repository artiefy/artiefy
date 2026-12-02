'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { Header } from '~/components/estudiantes/layout/Header';

// Desktop with a real hover pointer. Touch screens and small viewports keep
// the user project workspace headerless, as before.
const AUTO_HIDE_QUERY = '(min-width: 768px) and (hover: hover)';

/** How close to the top edge (below the subscription banner) reveals it. */
const REVEAL_EDGE_PX = 2;

// Layers the header opens outside its own DOM (Clerk's account popover,
// Radix popovers, menus and dialogs): the pointer over them keeps it open.
const HEADER_LAYER_SELECTOR = [
  '[data-radix-popper-content-wrapper]',
  '[class*="cl-userButtonPopover"]',
  '[role="dialog"]',
  '[role="menu"]',
].join(', ');

const subscribeToAutoHideQuery = (onChange: () => void) => {
  const query = window.matchMedia(AUTO_HIDE_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};
const getCanAutoHide = () => window.matchMedia(AUTO_HIDE_QUERY).matches;
// The server cannot know the device, so it renders no header (as before).
const getCanAutoHideOnServer = () => false;

// NotificationSubscription writes the banner height as an inline custom
// property on <html>; reading it there costs no style recalculation.
const getBannerHeight = () =>
  Number.parseFloat(
    document.documentElement.style.getPropertyValue(
      '--subscription-banner-height'
    )
  ) || 0;

/**
 * Site header for the user project workspace
 * (`/estudiantes/proyectos/<id>/trabajar`). It stays out of view until the
 * mouse touches the top edge of the viewport, or keyboard focus moves into
 * it; then it slides in over the page while a veil blurs everything below,
 * section menu included. It hides again once the pointer moves below it and
 * focus is elsewhere. Styles: `.workspace-auto-header` in globals.css.
 */
export function WorkspaceAutoHideHeader() {
  const canAutoHide = useSyncExternalStore(
    subscribeToAutoHideQuery,
    getCanAutoHide,
    getCanAutoHideOnServer
  );
  const [isRevealed, setIsRevealed] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!canAutoHide) return;

    const isAtTopEdge = (clientY: number) =>
      clientY <= getBannerHeight() + REVEAL_EDGE_PX;

    const handlePointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      const root = rootRef.current;
      if (!root) return;

      if (isAtTopEdge(event.clientY)) {
        setIsRevealed(true);
        return;
      }
      if (root.dataset.revealed !== 'true') return;

      const { target } = event;
      if (
        target instanceof Element &&
        (root.contains(target) || target.closest(HEADER_LAYER_SELECTOR))
      ) {
        return;
      }

      const headerBottom =
        root.querySelector('[data-site-header]')?.getBoundingClientRect()
          .bottom ?? 0;
      if (event.clientY > headerBottom) setIsRevealed(false);
    };

    // A fast flick out of the window through the top can skip the last
    // pixel; leaving the document there still counts as reaching it.
    const handleMouseOut = (event: MouseEvent) => {
      if (event.relatedTarget === null && isAtTopEdge(event.clientY)) {
        setIsRevealed(true);
      }
    };

    document.addEventListener('pointermove', handlePointerMove, {
      passive: true,
    });
    document.addEventListener('mouseout', handleMouseOut);
    return () => {
      document.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('mouseout', handleMouseOut);
      setIsRevealed(false);
    };
  }, [canAutoHide]);

  return (
    <div
      ref={rootRef}
      data-workspace-auto-header=""
      data-revealed={canAutoHide && isRevealed ? 'true' : 'false'}
      className="workspace-auto-header"
    >
      {canAutoHide ? (
        <>
          <Header />
          <div aria-hidden="true" className="workspace-header-veil" />
        </>
      ) : null}
    </div>
  );
}
