'use client';

import { useId, useState } from 'react';

import type {
  AuthSession,
  AuthSessionViewModel,
} from '@/features/auth/session';

import { NAME_MAX } from '../../model/settings-rules';
import { PencilIcon } from './settings-chrome';

export function SettingsName({
  user,
  onSave,
}: Readonly<{
  user: AuthSession['user'];
  onSave: AuthSessionViewModel['updateName'];
}>) {
  const hintId = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shown = user.name ?? user.login;

  function edit(value: string | null) {
    setDraft(value);
    setError(null);
  }

  async function save(value: string) {
    setSaving(true);
    const problem = await onSave(value.trim() || null);
    setSaving(false);
    if (problem) setError(problem);
    else edit(null);
  }

  if (draft === null)
    return (
      <div className="settings-name">
        <h2>{shown}</h2>
        <button
          type="button"
          className="settings-name__edit"
          onClick={() => edit(user.chosenName ?? '')}
        >
          <PencilIcon />
          Edit name
        </button>
      </div>
    );
  return (
    <form
      className="settings-name-form"
      onSubmit={(event) => {
        event.preventDefault();
        void save(draft);
      }}
    >
      <label>
        <span>Name</span>
        <input
          value={draft}
          maxLength={NAME_MAX}
          placeholder={user.chosenName ? user.login : shown}
          autoComplete="name"
          autoFocus
          aria-describedby={hintId}
          aria-invalid={error ? true : undefined}
          onChange={(event) => setDraft(event.target.value)}
        />
      </label>
      <button type="submit" className="primary-button" disabled={saving}>
        {saving ? 'Saving…' : 'Save'}
      </button>
      <button
        type="button"
        className="ghost-button"
        disabled={saving}
        onClick={() => edit(null)}
      >
        Cancel
      </button>
      <p id={hintId} role={error ? 'alert' : undefined}>
        {error ??
          'Your team sees this name. Leave it empty to use the one from GitHub.'}
      </p>
    </form>
  );
}
