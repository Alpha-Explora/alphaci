'use client';

import { useId, useState, type FormEvent } from 'react';

import type { InstanceInput } from '../../data/instances-repository';

const EMPTY: InstanceInput = { name: '', url: '' };

export function InstanceForm({
  initial = EMPTY,
  action,
  busy,
  onSave,
  onCancel,
}: Readonly<{
  initial?: InstanceInput;
  action: string;
  busy: boolean;
  onSave: (input: InstanceInput) => Promise<boolean>;
  onCancel?: () => void;
}>) {
  const id = useId();
  const [name, setName] = useState(initial.name);
  const [url, setUrl] = useState(initial.url);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!(await onSave({ name: name.trim(), url: url.trim() }))) return;
    setName(initial.name);
    setUrl(initial.url);
  };
  return (
    <form
      className="admin-instances__form"
      onSubmit={(event) => void submit(event)}
    >
      <div>
        <label htmlFor={`${id}-name`}>Name</label>
        <input
          id={`${id}-name`}
          value={name}
          maxLength={60}
          onChange={(event) => setName(event.target.value)}
          placeholder="St. Peter"
          autoComplete="off"
        />
      </div>
      <div>
        <label htmlFor={`${id}-url`}>Address</label>
        <input
          id={`${id}-url`}
          value={url}
          maxLength={300}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="https://alphaci.example.com"
          autoComplete="off"
          inputMode="url"
          spellCheck={false}
        />
      </div>
      <span className="admin-instances__buttons">
        <button
          type="submit"
          className="primary-button"
          disabled={busy || !name.trim() || !url.trim()}
        >
          {action}
        </button>
        {onCancel ? (
          <button type="button" className="ghost-button" onClick={onCancel}>
            Cancel
          </button>
        ) : null}
      </span>
    </form>
  );
}
