'use client';

import {
  customResolutionChoice,
  resolveResolution,
  type DevicePresetId,
  type Resolution,
} from '../../model/qa-studio-rules';
import { useRememberedChoice } from './use-remembered-flag';

export const STUDIO_RESOLUTION_KEYS: Readonly<Record<DevicePresetId, string>> =
  {
    desktop: 'alphaci.qa-studio.resolution.desktop',
    tablet: 'alphaci.qa-studio.resolution.tablet',
    mobile: 'alphaci.qa-studio.resolution.mobile',
  };

export interface StudioResolutionState {
  resolution: Resolution;
  chooseResolution: (choice: string) => void;
  chooseCustomResolution: (width: number, height: number) => void;
}

export function useStudioResolution(
  deviceId: DevicePresetId,
): StudioResolutionState {
  const [desktop, setDesktop] = useRememberedChoice(
    STUDIO_RESOLUTION_KEYS.desktop,
    (stored) => resolveResolution('desktop', stored).choice,
  );
  const [tablet, setTablet] = useRememberedChoice(
    STUDIO_RESOLUTION_KEYS.tablet,
    (stored) => resolveResolution('tablet', stored).choice,
  );
  const [mobile, setMobile] = useRememberedChoice(
    STUDIO_RESOLUTION_KEYS.mobile,
    (stored) => resolveResolution('mobile', stored).choice,
  );
  const choices = { desktop, tablet, mobile };
  const setters = { desktop: setDesktop, tablet: setTablet, mobile: setMobile };

  function chooseResolution(choice: string) {
    setters[deviceId](resolveResolution(deviceId, choice).choice);
  }

  return {
    resolution: resolveResolution(deviceId, choices[deviceId]),
    chooseResolution,
    chooseCustomResolution: (width, height) =>
      chooseResolution(customResolutionChoice(width, height)),
  };
}
