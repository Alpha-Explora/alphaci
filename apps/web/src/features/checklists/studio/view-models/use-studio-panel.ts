'use client';

import { useState } from 'react';

import { studioRailPinnedKey } from '../../model/qa-studio-rules';
import { useRememberedFlag } from './use-remembered-flag';

export interface StudioPanelState {
  isRailPinned: boolean;
  toggleRailPinned: () => void;
  railHoverSuppressed: boolean;
  releaseRailHover: () => void;
}

export function useStudioPanel(studio: 'qa' | 'po'): StudioPanelState {
  const [isRailPinned, togglePinned] = useRememberedFlag(
    studioRailPinnedKey(studio),
    false,
  );
  const [railHoverSuppressed, setSuppressed] = useState(false);

  return {
    isRailPinned,
    toggleRailPinned: () => {
      if (isRailPinned) setSuppressed(true);
      togglePinned();
    },
    railHoverSuppressed,
    releaseRailHover: () => setSuppressed(false),
  };
}
