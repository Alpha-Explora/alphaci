'use client';

import './story-panel.css';

import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';

import { useDismiss } from '@/shared/browser/use-dismiss';

import {
  canEditBoard,
  type BoardCard,
  type ProjectBoard,
} from '../../model/board-rules';
import type { ProjectRequirementsViewModel } from '../../requirements';
import type { ProjectBoardViewModel } from '../view-models/use-project-board-view-model';
import {
  storyRecord,
  useStoryEditing,
  type StoryEditing,
} from '../view-models/use-story-editing';
import { CloseIcon } from './board-icons';
import { MoreMenu } from './more-menu';
import { StoryActivity, StoryQa } from './story-details';
import { StoryComments } from './story-comments';
import { StoryFacts } from './story-facts';
import { StoryImages } from './story-images';
import { StoryCriteria, StoryTest, StoryTitle } from './story-text';

function StoryMenu({ editing }: Readonly<{ editing: StoryEditing }>) {
  return (
    <MoreMenu label="More for this story">
      {(choose) => (
        <>
          <button
            type="button"
            disabled={!editing.canMoveUp}
            onClick={choose(() => editing.move(-1))}
          >
            Move up
          </button>
          <button
            type="button"
            disabled={!editing.canMoveDown}
            onClick={choose(() => editing.move(1))}
          >
            Move down
          </button>
          <button
            type="button"
            data-danger="true"
            onClick={choose(editing.askDelete)}
          >
            Delete
          </button>
        </>
      )}
    </MoreMenu>
  );
}

function DeleteQuestion({ editing }: Readonly<{ editing: StoryEditing }>) {
  if (!editing.confirmingDelete) return null;
  return (
    <div className="story-delete" role="group" aria-label="Delete this story?">
      <p>Delete this story? QA testing under way keeps its copy.</p>
      <button
        type="button"
        className="hier-btn-danger"
        disabled={editing.saving}
        onClick={editing.confirmDelete}
      >
        {editing.saving ? 'Deleting…' : 'Delete'}
      </button>
      <button
        type="button"
        className="tool-button"
        disabled={editing.saving}
        onClick={editing.keep}
      >
        Keep it
      </button>
    </div>
  );
}

function StoryProblem({
  vm,
  editing,
}: Readonly<{ vm: ProjectBoardViewModel; editing: StoryEditing | null }>) {
  const problem = vm.error ?? (editing?.part ? null : editing?.error);
  if (!problem) return null;
  return (
    <p className="board-error" role="alert">
      {problem}
    </p>
  );
}

function usePanel(onClose: () => void) {
  const root = useRef<HTMLElement>(null);
  const close = () => {
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && root.current?.contains(focused))
      focused.blur();
    onClose();
  };
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    root.current?.focus();
    return () => opener?.focus();
  }, []);
  useDismiss(true, root, () => {
    const busy = root.current?.querySelector(
      'form, .board-menu__panel, [data-draft]',
    );
    if (!busy && !document.querySelector('.qa-lightbox')) close();
  });
  return { root, close };
}

export function StoryPanel({
  vm,
  board,
  card,
  deliveryProjectId,
  requirements,
}: Readonly<{
  vm: ProjectBoardViewModel;
  board: ProjectBoard;
  card: BoardCard;
  deliveryProjectId: string;
  requirements: ProjectRequirementsViewModel;
}>) {
  const titleId = useId();
  const { root, close } = usePanel(() => vm.open(null));
  const canEdit = canEditBoard(board);
  const story = storyRecord(requirements, card);
  const item = story?.item ?? null;
  const { title, acceptanceCriteria } = item ?? card;
  const editing = useStoryEditing({
    story: canEdit ? story : null,
    requirements,
    onChanged: vm.reload,
    onDeleted: () => {
      vm.open(null);
      vm.reload();
    },
  });
  return createPortal(
    <aside
      className="story-panel"
      ref={root}
      role="dialog"
      tabIndex={-1}
      aria-labelledby={titleId}
    >
      <header className="story-panel__head">
        <span>{card.featureName}</span>
        {editing ? <StoryMenu editing={editing} /> : null}
        <button
          type="button"
          className="board-icon-button"
          aria-label="Close"
          onClick={close}
        >
          <CloseIcon />
        </button>
      </header>
      {editing ? <DeleteQuestion editing={editing} /> : null}
      <StoryTitle id={titleId} title={title} editing={editing} />
      <StoryProblem vm={vm} editing={editing} />
      <StoryFacts
        vm={vm}
        board={board}
        card={card}
        item={item}
        canEdit={canEdit}
        editing={editing}
      />
      <StoryTest editing={editing} />
      <StoryCriteria criteria={acceptanceCriteria} editing={editing} />
      <StoryImages card={card} canEdit={canEdit} onChanged={vm.reload} />
      <StoryQa deliveryProjectId={deliveryProjectId} card={card} item={item} />
      <StoryComments
        card={card}
        canComment={board.iteration.status === 'active'}
        onChanged={vm.reload}
      />
      <StoryActivity
        key={String(card.rowVersion) + (card.qaResult ?? '')}
        deliveryProjectId={deliveryProjectId}
        itemId={card.id}
      />
    </aside>,
    document.body,
  );
}
