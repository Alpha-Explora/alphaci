'use client';

import './rename-archive.css';

import { useRenameArchiveViewModel } from '../view-models/use-rename-archive-view-model';
import {
  RenameArchiveDialogs,
  RenameArchiveNotice,
} from './rename-archive-dialogs';

export function RepositorySettings({
  repositoryId,
  name,
  archived,
  onChanged,
}: Readonly<{
  repositoryId: string;
  name: string;
  archived: boolean;
  onChanged: () => void;
}>) {
  const vm = useRenameArchiveViewModel({ onChanged });
  const target = { kind: 'repository', id: repositoryId, name } as const;
  const busy = vm.busyId !== null;
  return (
    <section
      className="rename-archive"
      aria-label="Repository name and archive"
    >
      <RenameArchiveNotice vm={vm} />
      {archived ? (
        <div className="rename-archive__row">
          <p>
            <strong>This repository is archived</strong>
            <span>GitHub keeps it read-only until you restore it.</span>
          </p>
          <button
            type="button"
            className="ghost-button"
            disabled={busy}
            onClick={() => void vm.restore(target)}
          >
            {busy ? 'Restoring…' : 'Restore'}
          </button>
        </div>
      ) : (
        <>
          <div className="rename-archive__row">
            <p>
              <strong>Rename repository</strong>
              <span>Changes the name here and on GitHub.</span>
            </p>
            <button
              type="button"
              className="ghost-button"
              onClick={() => vm.start('rename', target)}
            >
              Rename
            </button>
          </div>
          <div className="rename-archive__row">
            <p>
              <strong>Archive repository</strong>
              <span>Makes it read-only here and on GitHub.</span>
            </p>
            <button
              type="button"
              className="ghost-button"
              onClick={() => vm.start('archive', target)}
            >
              Archive
            </button>
          </div>
        </>
      )}
      <RenameArchiveDialogs vm={vm} />
    </section>
  );
}
