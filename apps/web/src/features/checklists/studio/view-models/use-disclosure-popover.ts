'use client';

import {
  useEffect,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type RefObject,
} from 'react';

export interface DisclosurePopoverRefs {
  triggerRef: RefObject<HTMLButtonElement | null>;
  rootRef: RefObject<HTMLElement | null>;
}

export interface DisclosurePopover {
  open: boolean;
  toggle: () => void;
  close: (returnFocus?: boolean) => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  onBlur: (event: FocusEvent<HTMLElement>) => void;
}

export function useDisclosurePopover({
  triggerRef,
  rootRef,
}: DisclosurePopoverRefs): DisclosurePopover {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: Event) {
      if (rootRef.current?.contains(event.target as Node | null)) return;
      setOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open, rootRef]);

  function close(returnFocus = true) {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (!open || event.key !== 'Escape') return;
    event.preventDefault();
    close(true);
  }

  function onBlur(event: FocusEvent<HTMLElement>) {
    const next = event.relatedTarget as Node | null;
    if (!open || !next || rootRef.current?.contains(next)) return;
    setOpen(false);
  }

  return {
    open,
    toggle: () => setOpen((value) => !value),
    close,
    onKeyDown,
    onBlur,
  };
}
