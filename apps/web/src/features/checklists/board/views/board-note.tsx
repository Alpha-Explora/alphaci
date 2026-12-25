'use client';

import type { AppRole } from '@/shared/api/contracts';

import { IterationNextStep } from '../../iteration';
import type { ProjectBoard } from '../../model/board-rules';

function Note({
  children,
}: Readonly<{ children: React.ReactNode }>): React.ReactNode {
  return (
    <p className="board-note" role="status">
      {children}
    </p>
  );
}

export function BoardNote({
  deliveryProjectId,
  appRole,
  board,
  shown,
  onNewFeature,
  onImport,
  onOpenHistory,
}: Readonly<{
  deliveryProjectId: string;
  appRole: AppRole | null | undefined;
  board: ProjectBoard;
  shown: number;
  onNewFeature: () => void;
  onImport: () => void;
  onOpenHistory?: () => void;
}>) {
  if (board.iteration.status !== 'active') {
    return (
      <>
        <Note>
          This version is delivered, so its stories no longer move.{' '}
          {onOpenHistory ? (
            <button
              type="button"
              className="inline-link"
              onClick={onOpenHistory}
            >
              View in Release
            </button>
          ) : null}
        </Note>
        <IterationNextStep
          deliveryProjectId={deliveryProjectId}
          enabled
          appRole={appRole}
        />
      </>
    );
  }
  if (!board.permissions.canManage && board.cards.length === 0)
    return <Note>No stories yet. Your Product owner writes them.</Note>;
  if (board.features.length === 0) {
    return (
      <Note>
        Start with a Feature: what this Project must do, told as User stories.{' '}
        <button type="button" className="inline-link" onClick={onNewFeature}>
          Add the first Feature
        </button>{' '}
        or{' '}
        <button type="button" className="inline-link" onClick={onImport}>
          import stories from a file
        </button>
        .
      </Note>
    );
  }
  if (board.cards.length === 0)
    return <Note>No stories yet. Add the first one to a Feature.</Note>;
  return shown > 0 ? null : <Note>No story matches these filters.</Note>;
}
