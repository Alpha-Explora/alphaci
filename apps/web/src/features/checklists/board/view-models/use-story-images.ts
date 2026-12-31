'use client';

import { useEffect, useState } from 'react';

import { imageFromFile } from '../../data/evidence-capture-repository';
import { storyImagesRepository } from '../../data/story-images-repository';
import type { BoardCard } from '../../model/board-rules';
import {
  STORY_IMAGES_MAX,
  storyImageError,
  type StoryImage,
} from '../../model/story-image-rules';

const NOT_LOADED = 'The images could not be loaded. Try again in a moment.';
const NOT_SAVED = 'The image could not be saved. Try again in a moment.';
const NOT_REMOVED = 'The image could not be removed. Try again in a moment.';

export function useStoryImages(card: BoardCard, onChanged: () => void) {
  const { requirementId, id: itemId } = card;
  const expected = card.imageCount > 0;
  const [images, setImages] = useState<readonly StoryImage[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!expected) return;
    let current = true;
    storyImagesRepository
      .list({ requirementId, itemId })
      .then((next) => {
        if (current) setImages(next);
      })
      .catch((cause: unknown) => {
        if (current) setError(storyImageError(cause, NOT_LOADED));
      });
    return () => {
      current = false;
    };
  }, [requirementId, itemId, expected, round]);

  const shown = images ?? [];

  async function change(action: () => Promise<void>, failed: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (cause) {
      setError(storyImageError(cause, failed));
    } finally {
      setBusy(false);
      onChanged();
    }
  }

  return {
    images: shown,
    loading: expected && images === null && error === null,
    busy,
    error,
    full: shown.length >= STORY_IMAGES_MAX,
    add: (files: readonly File[]) =>
      change(async () => {
        for (const file of files.slice(0, STORY_IMAGES_MAX - shown.length)) {
          const saved = await storyImagesRepository.add(
            { requirementId, itemId },
            await imageFromFile(file),
          );
          setImages((current) => [...(current ?? []), saved]);
        }
      }, NOT_SAVED),
    remove: (imageId: string) =>
      change(async () => {
        await storyImagesRepository.remove({ requirementId, itemId }, imageId);
        setImages((current) =>
          (current ?? []).filter((image) => image.id !== imageId),
        );
      }, NOT_REMOVED),
    refresh: () => {
      const stale = shown.some(
        ({ urlExpiresAt }) => Date.parse(urlExpiresAt) <= Date.now(),
      );
      if (stale) setRound((value) => value + 1);
    },
  };
}
