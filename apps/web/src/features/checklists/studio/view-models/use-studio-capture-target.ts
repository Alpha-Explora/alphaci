'use client';

import { useState } from 'react';

import type { PreviewCaptureTarget } from './preview-capture-target';

function afterPaint(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

export function useStudioCaptureTarget(): {
  target: PreviewCaptureTarget;
  capturing: boolean;
} {
  const [capturing, setCapturing] = useState(false);
  const [target] = useState<PreviewCaptureTarget>(() => ({
    current: null,
    whileCapturing: async (capture) => {
      setCapturing(true);
      try {
        await afterPaint();
        return await capture();
      } finally {
        setCapturing(false);
      }
    },
  }));
  return { target, capturing };
}
