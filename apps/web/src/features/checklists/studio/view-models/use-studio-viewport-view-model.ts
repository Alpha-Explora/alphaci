'use client';

import { useState } from 'react';

import {
  canFramePreview,
  displayHost,
  previewFrameSandbox,
  previewUnavailableReason,
  type ProjectBranchPreview,
} from '@/features/projects';
import {
  useBranchPreviewsViewModel,
  useDashboardOrigin,
} from '@/features/projects/previews';

import {
  chromeSize,
  devicePreset,
  CUSTOM_RESOLUTION_OPTION,
  customResolutionChoice,
  fitDeviceScale,
  frameChrome,
  previewPageUrl,
  resolveDeviceDimensions,
  resolveEnvironment,
  scaleLabel,
  scalePercent,
  studioEnvironments,
  type DeviceDimensions,
  type DeviceOrientation,
  type DevicePreset,
  type DevicePresetId,
  type Resolution,
  type StudioEnvironment,
} from '../../model/qa-studio-rules';
import { useCopyLink, type CopyLinkStatus } from './use-copy-link';
import { usePaneSize } from './use-pane-size';
import {
  useStudioFullScreen,
  type StudioFullScreenState,
} from './use-studio-full-screen';
import { useStudioPanel, type StudioPanelState } from './use-studio-panel';
import { useStudioResolution } from './use-studio-resolution';

export interface StudioViewportViewModel
  extends StudioFullScreenState, StudioPanelState {
  status: 'loading' | 'ready' | 'error';
  error: string | null;
  providerError: string | null;
  environments: StudioEnvironment[];
  environment: StudioEnvironment | null;
  selectEnvironment: (key: string) => void;
  device: DevicePreset;
  setDevice: (id: DevicePresetId) => void;
  orientation: DeviceOrientation;
  resolution: Resolution;
  setResolution: (value: string) => void;
  setCustomResolution: (width: number, height: number) => void;
  dimensions: DeviceDimensions;
  attachStage: (element: HTMLDivElement | null) => void;
  scale: number;
  scalePercent: string | null;
  scaleLabel: string | null;
  canRotate: boolean;
  rotate: () => void;
  pageUrl: string | null;
  copyLink: () => Promise<void>;
  copyLinkStatus: CopyLinkStatus;
  host: string | null;
  sandbox: string | null;
  canFrame: boolean;
  unavailableReason: string | null;
  frameKey: string;
  reload: () => void;
  retry: () => void;
}

interface FrameState {
  pageUrl: string | null;
  host: string | null;
  sandbox: string | null;
  canFrame: boolean;
  unavailableReason: string | null;
}

const NO_FRAME: FrameState = {
  pageUrl: null,
  host: null,
  sandbox: null,
  canFrame: false,
  unavailableReason: null,
};

function frameState(
  preview: ProjectBranchPreview | null,
  origin: string | null,
): FrameState {
  if (!preview) return NO_FRAME;
  const pageUrl = preview.previewUrl
    ? previewPageUrl(preview.previewUrl, '/')
    : null;
  const canFrame = pageUrl !== null && canFramePreview(preview);
  return {
    pageUrl,
    host: preview.previewUrl ? displayHost(preview.previewUrl) : null,
    sandbox: origin && pageUrl ? previewFrameSandbox(pageUrl, origin) : null,
    canFrame,
    unavailableReason: canFrame ? null : previewUnavailableReason(preview),
  };
}

function frameKeyOf(
  environment: StudioEnvironment | null,
  pageUrl: string | null,
  nonce: number,
): string {
  return `${environment?.key ?? 'none'}|${pageUrl ?? ''}|${String(nonce)}`;
}

export function useStudioViewportViewModel(options: {
  projectId: string;
  enabled: boolean;
  studio?: 'qa' | 'po';
}): StudioViewportViewModel {
  const previews = useBranchPreviewsViewModel(options);
  const origin = useDashboardOrigin();
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [deviceId, setDeviceId] = useState<DevicePresetId>('desktop');
  const [orientation, setOrientation] = useState<DeviceOrientation>('portrait');
  const fullScreen = useStudioFullScreen();
  const panel = useStudioPanel(options.studio ?? 'qa');
  const [nonce, setNonce] = useState(0);

  const environments = studioEnvironments(previews.previews);
  const environment = resolveEnvironment(environments, selectedKey);
  const preview = environment?.preview ?? null;
  const frame = frameState(preview, origin);
  const device = devicePreset(deviceId);
  const { resolution, chooseResolution, chooseCustomResolution } =
    useStudioResolution(deviceId);
  const copy = useCopyLink(frame.pageUrl);
  const stage = usePaneSize<HTMLDivElement>();
  const dimensions = resolveDeviceDimensions(device, orientation, resolution);
  const chrome = chromeSize(frameChrome(device.frame, dimensions.orientation));
  const scale = fitDeviceScale(
    dimensions.width,
    dimensions.height,
    stage.width,
    stage.height,
    chrome.width,
    chrome.height,
  );

  function setResolution(value: string) {
    chooseResolution(
      value === CUSTOM_RESOLUTION_OPTION
        ? customResolutionChoice(resolution.width, resolution.height)
        : value,
    );
  }

  return {
    status: previews.status,
    error: previews.error,
    providerError: previews.previews?.providerError ?? null,
    environments,
    environment,
    selectEnvironment: setSelectedKey,
    device,
    setDevice: setDeviceId,
    orientation,
    resolution,
    setResolution,
    setCustomResolution: chooseCustomResolution,
    dimensions,
    attachStage: stage.ref,
    scale,
    scalePercent: scalePercent(scale),
    scaleLabel: scaleLabel(scale),
    canRotate: device.rotatable,
    rotate: () => {
      if (device.rotatable)
        setOrientation((value) =>
          value === 'portrait' ? 'landscape' : 'portrait',
        );
    },
    ...frame,
    copyLink: copy.copy,
    copyLinkStatus: copy.status,
    frameKey: frameKeyOf(environment, frame.pageUrl, nonce),
    reload: () => setNonce((value) => value + 1),
    retry: previews.reload,
    ...fullScreen,
    ...panel,
  };
}
