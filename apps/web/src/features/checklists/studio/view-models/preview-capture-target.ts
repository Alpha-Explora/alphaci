'use client';

import { createContext, useContext, type RefObject } from 'react';

export interface PreviewCaptureTarget extends RefObject<HTMLIFrameElement | null> {
  whileCapturing?: <T>(capture: () => Promise<T>) => Promise<T>;
}

export const PreviewCaptureContext = createContext<PreviewCaptureTarget | null>(
  null,
);

export function usePreviewCaptureTarget(): PreviewCaptureTarget | null {
  return useContext(PreviewCaptureContext);
}
