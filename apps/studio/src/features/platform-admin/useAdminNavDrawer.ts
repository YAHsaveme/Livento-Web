import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";

export const ADMIN_DRAWER_QUERY = "(max-width: 767px)";

const focusableSelector =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Returns the element that should receive focus when Tab would leave the panel, or null to let the browser move focus. */
export function trapDrawerTab<T>(
  focusables: readonly T[],
  active: T | null,
  backwards: boolean,
): T | null {
  if (!focusables.length) return null;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const index = active === null ? -1 : focusables.indexOf(active);
  if (index === -1) return backwards ? last : first;
  if (backwards && active === first) return last;
  if (!backwards && active === last) return first;
  return null;
}

function subscribeDrawerViewport(onChange: () => void) {
  const query = window.matchMedia(ADMIN_DRAWER_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function readDrawerViewport() {
  return window.matchMedia(ADMIN_DRAWER_QUERY).matches;
}

/**
 * Off-canvas navigation state for viewports narrower than 768px (768-1023px uses the persistent icon rail).
 * `modal` is true only while the drawer is open in that range, so the persistent desktop rail never gets dialog semantics.
 * `enabled` follows the authorized shell: losing it (session expiry, sign-out) closes the drawer and releases the scroll lock.
 */
export function useAdminNavDrawer(enabled = true) {
  const [open, setOpen] = useState(false);
  const drawerViewport = useSyncExternalStore(
    subscribeDrawerViewport,
    readDrawerViewport,
    () => false,
  );
  const modal = enabled && open && drawerViewport;
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);

  const close = useCallback((restoreFocus = true) => {
    // Commit first: the background is inert while the drawer is open, so the trigger cannot take focus until then.
    flushSync(() => setOpen(false));
    if (restoreFocus) triggerRef.current?.focus();
  }, []);
  const openDrawer = useCallback(() => setOpen(true), []);
  /** Closes without moving focus; callers that navigate move focus to the new content themselves. */
  const dismiss = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (open && (!enabled || !drawerViewport)) setOpen(false);
  }, [open, enabled, drawerViewport]);

  useEffect(() => {
    if (!modal) return;
    closeRef.current?.focus();
    // The panel only becomes focusable once its visibility transition has started; retry on the next frame if needed.
    const frame =
      document.activeElement === closeRef.current
        ? 0
        : window.requestAnimationFrame(() => closeRef.current?.focus());
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const focusables = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(focusableSelector),
      );
      const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const target = trapDrawerTab(focusables, active, event.shiftKey);
      if (target) {
        event.preventDefault();
        target.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [modal, close]);

  return { open, modal, openDrawer, dismiss, close, triggerRef, closeRef, panelRef };
}
