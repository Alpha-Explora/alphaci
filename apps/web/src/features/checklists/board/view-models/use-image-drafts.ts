'use client';

import { useEffect, useRef, useState } from 'react';

import { imageFromFile } from '../../data/evidence-capture-repository';
import type { EvidenceImage } from '../../model/qa-attachment-types';
import { storyImageError } from '../../model/story-image-rules';

export interface ImageDraft {
  id: string;
  image: EvidenceImage;
  url: string;
}

export const IMAGE_UNREADABLE =
  'This image could not be read. Try another one.';

export type ImageDrafts = ReturnType<typeof useImageDrafts>;

export function useImageDrafts(max: number) {
  const [drafts, setDrafts] = useState<readonly ImageDraft[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const urls = useRef(new Set<string>());

  useEffect(() => {
    const open = urls.current;
    return () => open.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  async function add(files: readonly File[]) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      for (const file of files.slice(0, max - drafts.length)) {
        const image = await imageFromFile(file);
        const url = URL.createObjectURL(image.blob);
        urls.current.add(url);
        setDrafts((current) => [
          ...current,
          { id: crypto.randomUUID(), image, url },
        ]);
      }
    } catch (cause) {
      setError(storyImageError(cause, IMAGE_UNREADABLE));
    } finally {
      setBusy(false);
    }
  }

  return {
    drafts,
    busy,
    error,
    full: drafts.length >= max,
    add,
    clear: () => setDrafts([]),
    remove: (id: string) =>
      setDrafts((current) => current.filter((draft) => draft.id !== id)),
  };
}
