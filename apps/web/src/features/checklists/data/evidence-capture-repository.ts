import {
  cropRect,
  ENCODE_QUALITIES,
  ENCODE_SIDES,
  ENCODE_TYPES,
  fitWithin,
  frameMatchesViewport,
  meetsTarget,
  pickEncoding,
  SNIFF_BYTES,
  sniffImageType,
  type CropRect,
  type Size,
} from '../model/evidence-image-rules';
import type { EvidenceImage, QaImageType } from '../model/qa-attachment-types';

function imageError(code: string, message: string): Error {
  return Object.assign(new Error(message), { details: { code } });
}

export function supportsScreenCapture(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getDisplayMedia === 'function'
  );
}

type CropTargetLike = object;
type CropTargetStatic = {
  fromElement: (element: Element) => Promise<CropTargetLike>;
};
type CroppableTrack = MediaStreamTrack & {
  cropTo?: (target: CropTargetLike) => Promise<void>;
};
type ImageCaptureLike = { grabFrame: () => Promise<ImageBitmap> };
type ImageCaptureCtor = new (track: MediaStreamTrack) => ImageCaptureLike;

function regionCapture(): CropTargetStatic | null {
  const target = (globalThis as { CropTarget?: CropTargetStatic }).CropTarget;
  return target && typeof target.fromElement === 'function' ? target : null;
}

function imageCaptureCtor(): ImageCaptureCtor | null {
  const ctor = (globalThis as { ImageCapture?: ImageCaptureCtor }).ImageCapture;
  return typeof ctor === 'function' ? ctor : null;
}

type Drawable = CanvasImageSource & Partial<Size>;

function canvasOf(size: Size): {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext('2d');
  if (!context)
    throw imageError(
      'QA_ATTACHMENT_TYPE',
      'This browser cannot draw the image.',
    );
  return { canvas, context };
}

function toBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

function drawRegion(
  source: Drawable,
  region: CropRect,
  output: Size,
): HTMLCanvasElement {
  const { canvas, context } = canvasOf(output);
  context.drawImage(
    source,
    region.x,
    region.y,
    region.width,
    region.height,
    0,
    0,
    output.width,
    output.height,
  );
  return canvas;
}

type Candidate = EvidenceImage & { size: number };

async function encodeAt(
  canvas: HTMLCanvasElement,
  type: string,
  tried: Candidate[],
): Promise<Candidate | null> {
  for (const quality of ENCODE_QUALITIES) {
    const blob = await toBlob(canvas, type, quality);
    if (!blob || blob.type !== type) return null;
    const candidate = {
      blob,
      type: type as QaImageType,
      width: canvas.width,
      height: canvas.height,
      size: blob.size,
    };
    tried.push(candidate);
    if (meetsTarget(candidate, type)) return candidate;
  }
  return null;
}

export async function compressImage(
  source: Drawable,
  region: CropRect,
): Promise<EvidenceImage> {
  const tried: Candidate[] = [];
  for (const side of ENCODE_SIDES) {
    const canvas = drawRegion(source, region, fitWithin(region, side));
    for (const type of ENCODE_TYPES) {
      const done = await encodeAt(canvas, type, tried);
      if (done) return done;
    }
  }
  const best = pickEncoding(tried);
  if (!best)
    throw imageError(
      'QA_ATTACHMENT_TOO_LARGE',
      'The image is too large even after compression.',
    );
  return best;
}

async function headBytes(file: Blob): Promise<Uint8Array> {
  return new Uint8Array(await file.slice(0, SNIFF_BYTES).arrayBuffer());
}

async function decode(file: Blob): Promise<Drawable & Size> {
  if (typeof createImageBitmap === 'function') return createImageBitmap(file);
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return Object.assign(image, {
      width: image.naturalWidth,
      height: image.naturalHeight,
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function imageFromFile(file: Blob): Promise<EvidenceImage> {
  if (!sniffImageType(await headBytes(file))) {
    throw imageError(
      'QA_ATTACHMENT_TYPE',
      'The file is not a PNG, JPEG or WebP image.',
    );
  }
  const decoded = await decode(file);
  return compressImage(decoded, {
    x: 0,
    y: 0,
    width: decoded.width,
    height: decoded.height,
  });
}

function displayMediaOptions(): DisplayMediaStreamOptions {
  return {
    video: { displaySurface: 'browser' },
    audio: false,
    preferCurrentTab: true,
    selfBrowserSurface: 'include',
  } as DisplayMediaStreamOptions;
}

async function cropTrackTo(
  track: CroppableTrack,
  element: Element,
): Promise<boolean> {
  const target = regionCapture();
  if (!target || typeof track.cropTo !== 'function') return false;
  try {
    await track.cropTo(await target.fromElement(element));
    return true;
  } catch {
    return false;
  }
}

function nextFrame(video: HTMLVideoElement): Promise<void> {
  return new Promise((resolve) => {
    const withCallback = video as HTMLVideoElement & {
      requestVideoFrameCallback?: (cb: () => void) => number;
    };
    if (typeof withCallback.requestVideoFrameCallback === 'function')
      withCallback.requestVideoFrameCallback(() => resolve());
    else window.setTimeout(resolve, 120);
  });
}

async function grabFrame(
  stream: MediaStream,
  track: MediaStreamTrack,
): Promise<Drawable & Size> {
  const Ctor = imageCaptureCtor();
  if (Ctor) return new Ctor(track).grabFrame();
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  await video.play();
  await nextFrame(video);
  return Object.assign(video, {
    width: video.videoWidth,
    height: video.videoHeight,
  });
}

function viewportSize(): Size {
  return { width: window.innerWidth, height: window.innerHeight };
}

function regionFor(element: Element, frame: Size): CropRect {
  const whole = { x: 0, y: 0, width: frame.width, height: frame.height };
  const viewport = viewportSize();
  if (!frameMatchesViewport(frame, viewport)) return whole;
  return cropRect(element.getBoundingClientRect(), viewport, frame) ?? whole;
}

export async function captureElement(element: Element): Promise<EvidenceImage> {
  const stream = await navigator.mediaDevices.getDisplayMedia(
    displayMediaOptions(),
  );
  try {
    const [track] = stream.getVideoTracks();
    if (!track) throw new Error('The shared screen had no video.');
    const cropped = await cropTrackTo(track, element);
    const frame = await grabFrame(stream, track);
    const region = cropped
      ? { x: 0, y: 0, width: frame.width, height: frame.height }
      : regionFor(element, frame);
    return await compressImage(frame, region);
  } finally {
    for (const track of stream.getTracks()) track.stop();
  }
}
