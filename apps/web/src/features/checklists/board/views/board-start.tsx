'use client';

import { PlusIcon } from './board-icons';

export function BoardStart({
  onNewFeature,
  onImport,
}: Readonly<{ onNewFeature: () => void; onImport: () => void }>) {
  return (
    <section className="board-start" aria-labelledby="board-start-title">
      <h3 id="board-start-title">Start with a Feature</h3>
      <p>
        A Feature groups the stories your team builds. Write the first one, or
        bring your stories in from a spreadsheet.
      </p>
      <div>
        <button type="button" className="primary-button" onClick={onNewFeature}>
          <PlusIcon />
          New Feature
        </button>
        <button type="button" className="ghost-button" onClick={onImport}>
          Import stories
        </button>
      </div>
    </section>
  );
}
