import type {
  ProjectBranchPreview,
  ProjectPreviewsResponse,
} from '@/shared/api/contracts';
import { QA_BRANCH } from '@/shared/api/pipeline-branches';

import { normalizeRunAutomation } from './qa-automation-rules';
import { passedLabel } from './qa-run-rules';
import type { ProjectQaRun } from './project-run-types';

export { QA_BRANCH };

export interface StudioEnvironment {
  key: string;
  branch: string;
  label: string;
  preview: ProjectBranchPreview;
}

function isPageEnvironment(preview: ProjectBranchPreview): boolean {
  return preview.surface === undefined || preview.surface === 'page';
}

function isQaEnvironment(preview: ProjectBranchPreview): boolean {
  return preview.branch === QA_BRANCH && isPageEnvironment(preview);
}

function environmentKey(preview: ProjectBranchPreview): string {
  return `${preview.targetId}:${preview.branch}`;
}

export function studioEnvironments(
  previews: Pick<ProjectPreviewsResponse, 'branches'> | null,
): StudioEnvironment[] {
  const pages = (previews?.branches ?? []).filter(isQaEnvironment);
  const labelled = pages.length > 1;
  return pages.map((preview) => ({
    key: environmentKey(preview),
    branch: preview.branch,
    label: labelled
      ? `${preview.branch} · ${preview.targetName}`
      : preview.branch,
    preview,
  }));
}

export function defaultEnvironmentKey(
  environments: ReadonlyArray<StudioEnvironment>,
): string | null {
  return environments[0]?.key ?? null;
}

export function resolveEnvironment(
  environments: ReadonlyArray<StudioEnvironment>,
  selectedKey: string | null,
): StudioEnvironment | null {
  const chosen = environments.find((env) => env.key === selectedKey);
  if (chosen) return chosen;
  const fallback = defaultEnvironmentKey(environments);
  return environments.find((env) => env.key === fallback) ?? null;
}

export const NO_QA_ENVIRONMENT = {
  title: `No ${QA_BRANCH} deployment yet`,
  text: `QA Studio tests the ${QA_BRANCH} environment — the branch QA signs off before it is promoted to main. Once ${QA_BRANCH} has a frontend deployment, it opens here.`,
  runText: `QA runs are recorded against ${QA_BRANCH}. Once it is deployed, its run appears here.`,
} as const;

export type DevicePresetId = 'desktop' | 'tablet' | 'mobile';

export type DeviceFrame = 'browser' | 'tablet' | 'phone';

export type DeviceOrientation = 'portrait' | 'landscape';

export interface DevicePreset {
  id: DevicePresetId;
  label: string;
  width: number;
  height: number;
  frame: DeviceFrame;
  rotatable: boolean;
}

export const DEVICE_PRESETS: ReadonlyArray<DevicePreset> = [
  {
    id: 'desktop',
    label: 'Desktop',
    width: 1440,
    height: 900,
    frame: 'browser',
    rotatable: false,
  },
  {
    id: 'tablet',
    label: 'Tablet',
    width: 768,
    height: 1024,
    frame: 'tablet',
    rotatable: true,
  },
  {
    id: 'mobile',
    label: 'Mobile',
    width: 375,
    height: 812,
    frame: 'phone',
    rotatable: true,
  },
];

export function devicePreset(id: DevicePresetId): DevicePreset {
  return DEVICE_PRESETS.find((preset) => preset.id === id) ?? DEVICE_PRESETS[0];
}

export function dimensionsLabel(
  size: Readonly<{ width: number; height: number }>,
): string {
  return `${size.width} × ${size.height}`;
}

export interface ResolutionPreset {
  id: string;
  width: number;
  height: number;
  name: string | null;
}

function resolutionPreset(
  width: number,
  height: number,
  name: string | null = null,
): ResolutionPreset {
  return { id: `${width}x${height}`, width, height, name };
}

export const RESOLUTION_PRESETS: Readonly<
  Record<DevicePresetId, ReadonlyArray<ResolutionPreset>>
> = {
  desktop: [
    resolutionPreset(1280, 720),
    resolutionPreset(1366, 768),
    resolutionPreset(1440, 900),
    resolutionPreset(1536, 864),
    resolutionPreset(1920, 1080),
    resolutionPreset(2560, 1440),
  ],
  tablet: [
    resolutionPreset(768, 1024, 'iPad'),
    resolutionPreset(820, 1180, 'iPad Air'),
    resolutionPreset(834, 1194, 'iPad Pro 11"'),
    resolutionPreset(1024, 1366, 'iPad Pro 12.9"'),
  ],
  mobile: [
    resolutionPreset(360, 800, 'Android'),
    resolutionPreset(375, 667, 'iPhone SE'),
    resolutionPreset(375, 812, 'iPhone X/11 Pro'),
    resolutionPreset(390, 844, 'iPhone 14'),
    resolutionPreset(393, 852, 'iPhone 15'),
    resolutionPreset(412, 915, 'Pixel'),
    resolutionPreset(430, 932, 'iPhone Pro Max'),
  ],
};

export const CUSTOM_RESOLUTION_OPTION = 'custom';

export const CUSTOM_RESOLUTION_LIMITS = {
  minWidth: 320,
  maxWidth: 3840,
  minHeight: 320,
  maxHeight: 2400,
} as const;

export function defaultResolutionId(deviceId: DevicePresetId): string {
  const preset = devicePreset(deviceId);
  return resolutionPreset(preset.width, preset.height).id;
}

export interface Resolution {
  choice: string;
  width: number;
  height: number;
  preset: ResolutionPreset | null;
}

const CUSTOM_CHOICE = /^custom:(\d{1,5})x(\d{1,5})$/;

function inRange(value: number, min: number, max: number): boolean {
  return value >= min && value <= max;
}

function isValidCustomSize(width: number, height: number): boolean {
  const limits = CUSTOM_RESOLUTION_LIMITS;
  return (
    inRange(width, limits.minWidth, limits.maxWidth) &&
    inRange(height, limits.minHeight, limits.maxHeight)
  );
}

export function customResolutionChoice(width: number, height: number): string {
  return `custom:${width}x${height}`;
}

function parseCustomChoice(stored: string | null): Resolution | null {
  const match = CUSTOM_CHOICE.exec(stored ?? '');
  if (!match) return null;
  const [width, height] = [Number(match[1]), Number(match[2])];
  if (!isValidCustomSize(width, height)) return null;
  return {
    choice: customResolutionChoice(width, height),
    width,
    height,
    preset: null,
  };
}

export function resolveResolution(
  deviceId: DevicePresetId,
  stored: string | null,
): Resolution {
  const presets = RESOLUTION_PRESETS[deviceId];
  const known = presets.find((preset) => preset.id === stored);
  const custom = known ? null : parseCustomChoice(stored);
  if (custom) return custom;
  const preset =
    known ??
    presets.find((entry) => entry.id === defaultResolutionId(deviceId)) ??
    presets[0];
  return {
    choice: preset.id,
    width: preset.width,
    height: preset.height,
    preset,
  };
}

export function resolutionLabel(preset: ResolutionPreset): string {
  return preset.name
    ? `${dimensionsLabel(preset)} · ${preset.name}`
    : dimensionsLabel(preset);
}

export type CustomResolutionResult =
  { ok: true; width: number; height: number } | { ok: false; error: string };

function wholeNumber(raw: string): number | null {
  const text = raw.trim();
  return /^\d{1,5}$/.test(text) ? Number(text) : null;
}

export function validateCustomResolution(
  widthRaw: string,
  heightRaw: string,
): CustomResolutionResult {
  const limits = CUSTOM_RESOLUTION_LIMITS;
  const width = wholeNumber(widthRaw);
  const height = wholeNumber(heightRaw);
  if (width === null || !inRange(width, limits.minWidth, limits.maxWidth)) {
    return {
      ok: false,
      error: `Width must be a whole number from ${limits.minWidth} to ${limits.maxWidth}.`,
    };
  }
  if (height === null || !inRange(height, limits.minHeight, limits.maxHeight)) {
    return {
      ok: false,
      error: `Height must be a whole number from ${limits.minHeight} to ${limits.maxHeight}.`,
    };
  }
  return { ok: true, width, height };
}

export interface DeviceDimensions {
  width: number;
  height: number;
  orientation: DeviceOrientation;
}

export function resolveDeviceDimensions(
  preset: DevicePreset,
  orientation: DeviceOrientation,
  size: Readonly<{ width: number; height: number }> = preset,
): DeviceDimensions {
  const swap = preset.rotatable && orientation === 'landscape';
  const width = swap ? size.height : size.width;
  const height = swap ? size.width : size.height;
  return {
    width,
    height,
    orientation: width > height ? 'landscape' : 'portrait',
  };
}

export function orientationLabel(orientation: DeviceOrientation): string {
  return orientation === 'landscape' ? 'Landscape' : 'Portrait';
}

export interface FrameChrome {
  top: number;
  right: number;
  bottom: number;
  left: number;
  outsetX: number;
  outsetY: number;
}

const BROWSER_CHROME: FrameChrome = {
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
  outsetX: 0,
  outsetY: 0,
};
const TABLET_CHROME: FrameChrome = {
  top: 26,
  right: 26,
  bottom: 26,
  left: 26,
  outsetX: 0,
  outsetY: 0,
};

const FRAME_CHROME: Record<
  DeviceFrame,
  Record<DeviceOrientation, FrameChrome>
> = {
  browser: { portrait: BROWSER_CHROME, landscape: BROWSER_CHROME },
  tablet: { portrait: TABLET_CHROME, landscape: TABLET_CHROME },
  phone: {
    portrait: {
      top: 44,
      right: 12,
      bottom: 28,
      left: 12,
      outsetX: 3,
      outsetY: 0,
    },
    landscape: {
      top: 12,
      right: 28,
      bottom: 12,
      left: 44,
      outsetX: 0,
      outsetY: 3,
    },
  },
};

export function frameChrome(
  frame: DeviceFrame,
  orientation: DeviceOrientation,
): FrameChrome {
  return FRAME_CHROME[frame][orientation];
}

export function chromeSize(chrome: FrameChrome): {
  width: number;
  height: number;
} {
  return {
    width: chrome.left + chrome.right + 2 * chrome.outsetX,
    height: chrome.top + chrome.bottom + 2 * chrome.outsetY,
  };
}

export const MIN_DEVICE_SCALE = 0.05;

export function fitDeviceScale(
  deviceWidth: number,
  deviceHeight: number,
  stageWidth: number,
  stageHeight: number,
  chromeWidth: number,
  chromeHeight: number,
): number {
  if (
    deviceWidth <= 0 ||
    deviceHeight <= 0 ||
    stageWidth <= 0 ||
    stageHeight <= 0
  )
    return 1;
  const byWidth = (stageWidth - chromeWidth) / deviceWidth;
  const byHeight = (stageHeight - chromeHeight) / deviceHeight;
  return Math.max(MIN_DEVICE_SCALE, Math.min(1, byWidth, byHeight));
}

export function scaleLabel(scale: number): string | null {
  if (scale >= 1) return null;
  return `Scaled to ${Math.round(scale * 100)}%`;
}

export function viewportLabel(
  device: Pick<DevicePreset, 'label' | 'rotatable'>,
  dimensions: DeviceDimensions,
): string {
  const size = `${device.label} · ${dimensionsLabel(dimensions)}`;
  return device.rotatable
    ? `${size} · ${orientationLabel(dimensions.orientation)}`
    : size;
}

export function scalePercent(scale: number): string | null {
  if (scale >= 1) return null;
  return `${Math.round(scale * 100)}%`;
}

export function studioRailPinnedKey(studio: 'qa' | 'po'): string {
  return `alphaci.${studio}-studio.rail-pinned`;
}

export function launcherLabel(
  run: Pick<ProjectQaRun, 'summary'> | null,
  title = 'QA checklist',
): string {
  return run ? `${title} · ${passedLabel(run)}` : title;
}

export type AutomationSignalTone = 'running' | 'failed' | 'passed' | 'none';

export interface AutomationSignal {
  tone: AutomationSignalTone;
  label: string;
}

const SIGNAL_LABELS: Record<AutomationSignalTone, string> = {
  running: 'Automated tests running',
  failed: 'Automated tests failed',
  passed: 'Automated tests passed',
  none: 'No automated results',
};

function signalTone(
  statuses: ReadonlyArray<string | null>,
): AutomationSignalTone {
  if (statuses.includes('running')) return 'running';
  if (statuses.includes('failure')) return 'failed';
  if (statuses.includes('success')) return 'passed';
  return 'none';
}

export function automationSignal(
  run: { automation?: unknown } | null,
): AutomationSignal {
  const automation = normalizeRunAutomation(run?.automation);
  const tone = signalTone([
    automation.verify?.status ?? null,
    automation.quality?.status ?? null,
  ]);
  return { tone, label: SIGNAL_LABELS[tone] };
}

function originOf(url: string, base?: string): URL | null {
  try {
    return new URL(url, base);
  } catch {
    return null;
  }
}

export function previewPageUrl(
  previewUrl: string,
  path: string,
): string | null {
  const base = originOf(previewUrl);
  if (!base) return null;
  return new URL(path || '/', base.origin).toString();
}

export const RAIL_WIDTH_DEFAULT = 480;
export const RAIL_WIDTH_MIN = 360;
export const RAIL_WIDTH_STEP = 32;
const RAIL_PAGE_MIN = 240;

export function studioRailWidthKey(studio: 'qa' | 'po'): string {
  return `alphaci.${studio}-studio.rail-width`;
}

export function railWidthMax(panesWidth: number): number {
  return Math.max(RAIL_WIDTH_MIN, Math.round(panesWidth - RAIL_PAGE_MIN));
}

export function clampRailWidth(width: number, max: number): number {
  return Math.round(
    Math.min(Math.max(width, RAIL_WIDTH_MIN), Math.max(RAIL_WIDTH_MIN, max)),
  );
}

export function parseRailWidth(raw: string | null): number | null {
  if (!raw) return null;
  const value = Number(raw);
  return Number.isFinite(value) && value >= RAIL_WIDTH_MIN
    ? Math.round(value)
    : null;
}
