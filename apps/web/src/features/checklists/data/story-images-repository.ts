import type {
  StoryImageListWire,
  StoryImageWire,
} from '@/shared/api/contracts';
import { request } from '@/shared/api/request';

import { evidenceFileName } from '../model/evidence-image-rules';
import type { EvidenceImage } from '../model/qa-attachment-types';
import { storyImage, type StoryImage } from '../model/story-image-rules';

export interface StoryRef {
  requirementId: string;
  itemId: string;
}

const enc = encodeURIComponent;

function path({ requirementId, itemId }: StoryRef): string {
  return `/requirements/${enc(requirementId)}/items/${enc(itemId)}/images`;
}

export const storyImagesRepository = {
  async list(story: StoryRef): Promise<StoryImage[]> {
    const { items } = await request<StoryImageListWire>(path(story));
    return items.map(storyImage);
  },

  async add(story: StoryRef, image: EvidenceImage): Promise<StoryImage> {
    const body = new FormData();
    body.append('file', image.blob, evidenceFileName(image.type, new Date()));
    return storyImage(
      await request<StoryImageWire>(path(story), { method: 'POST', body }),
    );
  },

  async remove(story: StoryRef, imageId: string): Promise<void> {
    await request<unknown>(`${path(story)}/${enc(imageId)}`, {
      method: 'DELETE',
    });
  },
};
