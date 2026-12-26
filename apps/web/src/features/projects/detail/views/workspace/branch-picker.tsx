import type { RefObject } from 'react';

import type { BranchPickerViewModel } from '../../view-models/use-branch-picker-view-model';

export function BranchPicker({
  id,
  picker,
  searchRef,
  base,
  selected,
}: Readonly<{
  id: string;
  picker: BranchPickerViewModel;
  searchRef: RefObject<HTMLInputElement | null>;
  base: string;
  selected: string;
}>) {
  if (picker.total === 0) {
    return (
      <p id={id} className="ws-hint" role="status">
        {`There is no other branch to merge into ${base || 'this one'} yet. Push your branch first, then open this page again.`}
      </p>
    );
  }

  return (
    <section
      id={id}
      className="ws-branch-picker"
      aria-label="Choose the branch to merge"
      onKeyDown={(event) => {
        if (event.key === 'Escape') picker.dismiss();
      }}
    >
      <input
        ref={searchRef}
        type="search"
        className="ws-branch-picker__search"
        aria-label="Search branches"
        placeholder="Search branches"
        value={picker.query}
        onChange={(event) => picker.setQuery(event.target.value)}
      />
      {picker.names.length === 0 ? (
        <p className="ws-branch-picker__empty" role="status">
          No branch matches your search.
        </p>
      ) : (
        <ul className="ws-branch-picker__list">
          {picker.names.map((name) => (
            <li key={name}>
              <button
                type="button"
                className="ws-branch-picker__option"
                aria-current={name === selected ? 'true' : undefined}
                onClick={() => picker.choose(name)}
              >
                <code>{name}</code>
                <span className="ws-branch-picker__hint" aria-hidden="true">
                  {name === selected ? 'Chosen' : 'Choose'}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
