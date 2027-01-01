'use client';

import { useEffect, useRef, useState } from 'react';

import { storyCommentsRepository } from '../../data/story-comments-repository';
import type { BoardCard } from '../../model/board-rules';
import type { EvidenceImage } from '../../model/qa-attachment-types';
import {
  storyCommentError,
  type StoryComment,
} from '../../model/story-comment-rules';

const NOT_LOADED = 'The comments could not be loaded. Try again in a moment.';
const NOT_SAVED = 'The comment could not be saved. Try again in a moment.';
const NOT_DELETED = 'The comment could not be deleted. Try again in a moment.';

export function useStoryComments(card: BoardCard, onChanged: () => void) {
  const { requirementId, id: itemId, commentCount } = card;
  const [comments, setComments] = useState<readonly StoryComment[] | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const held = useRef({ count: 0, round: 0 });

  useEffect(() => {
    if (held.current.count === commentCount && held.current.round === round)
      return;
    let current = true;
    storyCommentsRepository
      .list({ requirementId, itemId })
      .then((next) => {
        if (!current) return;
        held.current = { count: next.length, round };
        setComments(next);
        setError(null);
      })
      .catch((cause: unknown) => {
        if (current) setError(storyCommentError(cause, NOT_LOADED));
      });
    return () => {
      current = false;
    };
  }, [requirementId, itemId, commentCount, round]);

  function keep(next: readonly StoryComment[]) {
    held.current = { ...held.current, count: next.length };
    setComments(next);
  }

  async function change(
    action: () => Promise<void>,
    failed: string,
  ): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    setError(null);
    try {
      await action();
      onChanged();
      return true;
    } catch (cause) {
      setError(storyCommentError(cause, failed));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const shown = comments ?? [];
  return {
    comments: shown,
    loading: commentCount > 0 && comments === null && error === null,
    busy,
    error,
    add: (text: string, images: readonly EvidenceImage[]) =>
      change(async () => {
        const saved = await storyCommentsRepository.add(
          { requirementId, itemId },
          text,
          images,
        );
        keep([...shown, saved]);
      }, NOT_SAVED),
    remove: (commentId: string) =>
      change(async () => {
        await storyCommentsRepository.remove(
          { requirementId, itemId },
          commentId,
        );
        keep(shown.filter(({ id }) => id !== commentId));
      }, NOT_DELETED),
    refresh: () => {
      const stale = shown.some(({ images }) =>
        images.some(
          ({ urlExpiresAt }) => Date.parse(urlExpiresAt) <= Date.now(),
        ),
      );
      if (stale) setRound((value) => value + 1);
    },
  };
}
