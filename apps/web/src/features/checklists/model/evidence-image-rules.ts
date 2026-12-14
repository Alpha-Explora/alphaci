import type { QaImageType } from './qa-attachment-types';

export const MAX_IMAGE_SIDE = 2560;

export const FALLBACK_IMAGE_SIDE = 1920;

export const TARGET_IMAGE_BYTES = 500 * 1024;

export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

export const MAX_IMAGE_PIXELS = 8000;

export const ENCODE_TYPES: ReadonlyArray<
  Extract<QaImageType, 'image/webp' | 'image/jpeg'>
> = ['image/webp', 'image/jpeg'];
export const ENCODE_QUALITIES: ReadonlyArray<number> = [0.85, 0.7, 0.55];
export const ENCODE_SIDES: ReadonlyArray<number> = [
  MAX_IMAGE_SIDE,
  FALLBACK_IMAGE_SIDE,
];

export interface Size {
  width: number;
  height: number;
}

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function fitWithin(size: Size, maxSide: number = MAX_IMAGE_SIDE): Size {
  const width = Math.max(1, Math.round(size.width));
  const height = Math.max(1, Math.round(size.height));
  const longest = Math.max(width, height);
  if (longest <= maxSide) return { width, height };
  const scale = maxSide / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function exceedsPixelLimit(size: Size): boolean {
  return size.width > MAX_IMAGE_PIXELS || size.height > MAX_IMAGE_PIXELS;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function cropRect(
  element: Box,
  viewport: Size,
  frame: Size,
): CropRect | null {
  if (
    viewport.width <= 0 ||
    viewport.height <= 0 ||
    frame.width <= 0 ||
    frame.height <= 0
  )
    return null;
  const sx = frame.width / viewport.width;
  const sy = frame.height / viewport.height;
  const left = clamp(Math.floor(element.left * sx), 0, frame.width);
  const top = clamp(Math.floor(element.top * sy), 0, frame.height);
  const right = clamp(
    Math.ceil((element.left + element.width) * sx),
    0,
    frame.width,
  );
  const bottom = clamp(
    Math.ceil((element.top + element.height) * sy),
    0,
    frame.height,
  );
  if (right - left < 1 || bottom - top < 1) return null;
  return { x: left, y: top, width: right - left, height: bottom - top };
}

export function frameMatchesViewport(
  frame: Size,
  viewport: Size,
  tolerance = 0.02,
): boolean {
  if (frame.height <= 0 || viewport.height <= 0) return false;
  const frameRatio = frame.width / frame.height;
  const viewportRatio = viewport.width / viewport.height;
  return Math.abs(frameRatio - viewportRatio) / viewportRatio <= tolerance;
}

export interface EncodedCandidate {
  type: string;
  size: number;
}

export function meetsTarget(
  candidate: EncodedCandidate,
  requested: string,
): boolean {
  return candidate.type === requested && candidate.size <= TARGET_IMAGE_BYTES;
}

export function pickEncoding<T extends EncodedCandidate>(
  candidates: ReadonlyArray<T>,
): T | null {
  const usable = candidates.filter(
    (candidate) =>
      isQaImageType(candidate.type) && candidate.size <= MAX_IMAGE_BYTES,
  );
  const [first, ...rest] = usable;
  if (!first) return null;
  return rest.reduce(
    (best, candidate) => (candidate.size < best.size ? candidate : best),
    first,
  );
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];
const RIFF = [0x52, 0x49, 0x46, 0x46];
const WEBP = [0x57, 0x45, 0x42, 0x50];

function startsWith(
  bytes: ArrayLike<number>,
  signature: ReadonlyArray<number>,
  offset = 0,
): boolean {
  if (bytes.length < offset + signature.length) return false;
  return signature.every((byte, index) => bytes[offset + index] === byte);
}

export const SNIFF_BYTES = 12;

export function sniffImageType(bytes: ArrayLike<number>): QaImageType | null {
  if (startsWith(bytes, PNG_SIGNATURE)) return 'image/png';
  if (startsWith(bytes, JPEG_SIGNATURE)) return 'image/jpeg';
  if (startsWith(bytes, RIFF) && startsWith(bytes, WEBP, 8))
    return 'image/webp';
  return null;
}

export function isQaImageType(value: string): value is QaImageType {
  return (
    value === 'image/png' || value === 'image/jpeg' || value === 'image/webp'
  );
}

const EXTENSIONS: Record<QaImageType, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function evidenceFileName(type: QaImageType, at: Date): string {
  const date = `${String(at.getFullYear())}${pad(at.getMonth() + 1)}${pad(at.getDate())}`;
  const time = `${pad(at.getHours())}${pad(at.getMinutes())}${pad(at.getSeconds())}`;
  return `evidence-${date}-${time}.${EXTENSIONS[type]}`;
}

export function firstImageIndex(types: ReadonlyArray<string>): number {
  return types.findIndex((type) => type.startsWith('image/'));
}
