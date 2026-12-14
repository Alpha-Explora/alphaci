'use client';

import { useState } from 'react';

import {
  DEFAULT_HOSTING_CHOICE,
  effectiveHostingChoice,
  hostingOptions,
  onpremSlotsForLayout,
  type HostingChoice,
  type HostingOption,
  type ServiceLayout,
} from '../model/hosting-choice-rules';
import type { OnpremHosting } from '../model/onprem-hosting-rules';
import type {
  HostSlot,
  SlotRuntimes,
} from '../model/setup-host-assignment-rules';

export interface HostingChoiceState {
  choice: HostingChoice;
  options: HostingOption[];
  select: (choice: HostingChoice) => void;
  layout: ServiceLayout;
  onpremSlots: HostSlot[];
  onpremRuntimes: SlotRuntimes;
}

export function useHostingChoice(input: {
  onprem: OnpremHosting;
  layout: ServiceLayout;
  selectedProjectKind: 'frontend' | 'backend';
  onpremRuntimes: SlotRuntimes;
}): HostingChoiceState {
  const [picked, setPicked] = useState<HostingChoice>(DEFAULT_HOSTING_CHOICE);
  const options = hostingOptions({
    onprem: input.onprem,
    layout: input.layout,
  });
  return {
    choice: effectiveHostingChoice(picked, options),
    options,
    select: setPicked,
    layout: input.layout,
    onpremSlots: onpremSlotsForLayout(input.layout, input.selectedProjectKind),
    onpremRuntimes: input.onpremRuntimes,
  };
}
