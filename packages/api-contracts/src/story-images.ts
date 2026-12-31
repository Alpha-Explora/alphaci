import type { QaAttachmentContentTypeName } from './qa-runs.js';

export interface StoryImage {
  id: string;
  contentType: QaAttachmentContentTypeName;
  byteSize: number;
  width: number;
  height: number;
  createdByLogin: string | null;
  createdAt: string;
  url: string;
  urlExpiresAt: string;
}

export interface StoryImageList {
  items: StoryImage[];
}
