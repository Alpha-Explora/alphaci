import type { StoryCommentWire } from '@/shared/api/contracts';

import {
  storyImage,
  storyImageError,
  type StoryImage,
} from './story-image-rules';
import { errorCode } from './wire-readers';

export const COMMENT_MAX_LENGTH = 4000;
export const COMMENT_IMAGES_MAX = 4;

export interface StoryComment extends Omit<StoryCommentWire, 'images'> {
  images: StoryImage[];
}

export function storyComment(wire: StoryCommentWire): StoryComment {
  return { ...wire, images: wire.images.map(storyImage) };
}

const MESSAGES: Readonly<Record<string, string>> = {
  ITERATION_DELIVERED: 'This version is delivered, so its stories are closed.',
  STORY_COMMENT_NOT_FOUND: 'This comment was already deleted.',
  STORY_COMMENT_FORBIDDEN:
    'Only the person who wrote a comment, a Product owner or an admin can delete it.',
};

export function storyCommentError(cause: unknown, fallback: string): string {
  return MESSAGES[errorCode(cause)] ?? storyImageError(cause, fallback);
}
