'use client';

import { useEffect, useState, type CSSProperties } from 'react';

function scrollParent(element: HTMLElement): HTMLElement | null {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if (overflowY === 'auto' || overflowY === 'scroll') return node;
  }
  return null;
}

export function useStudioFitHeight<T extends HTMLElement>() {
  const [element, setElement] = useState<T | null>(null);
  const [top, setTop] = useState<number | null>(null);

  useEffect(() => {
    if (!element) return;
    const scroller = scrollParent(element);
    const measure = () => {
      const offset =
        element.getBoundingClientRect().top + (scroller?.scrollTop ?? 0);
      setTop(Math.max(0, Math.ceil(offset)));
    };
    measure();
    window.addEventListener('resize', measure);
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(measure);
    for (
      let node: HTMLElement | null = element;
      node && node !== scroller;
      node = node.parentElement
    ) {
      observer?.observe(node);
    }
    return () => {
      window.removeEventListener('resize', measure);
      observer?.disconnect();
    };
  }, [element]);

  const style =
    top === null
      ? undefined
      : ({ '--qa-pane-top': `${top}px` } as CSSProperties);
  return { attach: setElement, style };
}
