import type { StoryImage } from './story-images.js';

export interface StoryComment {
  id: string;
  body: string;
  createdByLogin: string;
  createdAt: string;
  canDelete: boolean;
  images: StoryImage[];
}

export interface StoryCommentList {
  items: StoryComment[];
}
