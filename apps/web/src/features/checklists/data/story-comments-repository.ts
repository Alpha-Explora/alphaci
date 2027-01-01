import type {
  StoryCommentListWire,
  StoryCommentWire,
} from '@/shared/api/contracts';
import { request } from '@/shared/api/request';

import { evidenceFileName } from '../model/evidence-image-rules';
import type { EvidenceImage } from '../model/qa-attachment-types';
import { storyComment, type StoryComment } from '../model/story-comment-rules';
import type { StoryRef } from './story-images-repository';

const enc = encodeURIComponent;

function path({ requirementId, itemId }: StoryRef): string {
  return `/requirements/${enc(requirementId)}/items/${enc(itemId)}/comments`;
}

export const storyCommentsRepository = {
  async list(story: StoryRef): Promise<StoryComment[]> {
    const { items } = await request<StoryCommentListWire>(path(story));
    return items.map(storyComment);
  },

  async add(
    story: StoryRef,
    text: string,
    images: readonly EvidenceImage[],
  ): Promise<StoryComment> {
    const body = new FormData();
    body.append('body', text);
    for (const image of images)
      body.append(
        'images',
        image.blob,
        evidenceFileName(image.type, new Date()),
      );
    return storyComment(
      await request<StoryCommentWire>(path(story), { method: 'POST', body }),
    );
  },

  async remove(story: StoryRef, commentId: string): Promise<void> {
    await request<unknown>(`${path(story)}/${enc(commentId)}`, {
      method: 'DELETE',
    });
  },
};
