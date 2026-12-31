import type { StoryImageWire } from '@/shared/api/contracts';

import { attachmentErrorMessage, imageUrl } from './qa-attachment-rules';
import { errorCode } from './wire-readers';

export const STORY_IMAGES_MAX = 10;

export interface StoryImage extends Omit<StoryImageWire, 'url'> {
  url: string | null;
  caption: null;
}

export function storyImage(wire: StoryImageWire): StoryImage {
  return { ...wire, url: imageUrl(wire.url), caption: null };
}

const MESSAGES: Readonly<Record<string, string>> = {
  STORY_IMAGE_LIMIT: `A story holds up to ${String(STORY_IMAGES_MAX)} images. Remove one to add another.`,
  STORY_IMAGE_NOT_FOUND: 'This image was already removed.',
};

export function storyImageError(cause: unknown, fallback: string): string {
  return MESSAGES[errorCode(cause)] ?? attachmentErrorMessage(cause, fallback);
}

export function imagesNotSaved(count: number): string {
  return count === 1
    ? 'The story was added, but one image could not be saved. Open the story to add it again.'
    : `The story was added, but ${String(count)} images could not be saved. Open the story to add them again.`;
}
