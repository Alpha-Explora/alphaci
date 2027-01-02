'use client';

import { useState } from 'react';

import type { Instance } from '../../model/admin-types';
import {
  duration,
  INSTANCE_STATE,
  outageText,
  versionText,
} from '../../model/instance-rules';
import type { AdminInstancesViewModel } from '../view-models/use-admin-instances-view-model';
import { InstanceForm } from './instance-form';

const TIME = new Intl.DateTimeFormat('en-PH', {
  dateStyle: 'medium',
  timeStyle: 'short',
});
const time = (iso: string) => TIME.format(new Date(iso));

type Mode = 'view' | 'edit' | 'remove';

export function InstanceRow({
  instance,
  vm,
}: Readonly<{ instance: Instance; vm: AdminInstancesViewModel }>) {
  const [mode, setMode] = useState<Mode>('view');
  const state = INSTANCE_STATE[instance.state];
  return (
    <li>
      <div className="admin-instances__row">
        <div className="admin-instances__about">
          <h3>
            {instance.name}
            <span className={`status-chip status-chip-${state.tone}`}>
              {state.label}
            </span>
          </h3>
          <a href={instance.url} target="_blank" rel="noreferrer">
            {instance.url.replace('https://', '')}
          </a>
          {state.about ? <p className="admin-text">{state.about}</p> : null}
        </div>
        {mode === 'edit' ? null : (
          <Actions instance={instance} vm={vm} mode={mode} setMode={setMode} />
        )}
      </div>
      {mode === 'edit' ? (
        <InstanceForm
          initial={{ name: instance.name, url: instance.url }}
          action="Save"
          busy={vm.busy !== null}
          onSave={async (input) => {
            const saved = await vm.update(instance.id, input);
            if (saved) setMode('view');
            return saved;
          }}
          onCancel={() => setMode('view')}
        />
      ) : null}
      <Facts instance={instance} now={vm.readAt} />
      <History instance={instance} now={vm.readAt} />
    </li>
  );
}

function Actions({
  instance: { id, name },
  vm,
  mode,
  setMode,
}: Readonly<{
  instance: Instance;
  vm: AdminInstancesViewModel;
  mode: Mode;
  setMode: (mode: Mode) => void;
}>) {
  const busy = vm.busy !== null;
  if (mode === 'remove')
    return (
      <span className="admin-instances__buttons">
        <button
          type="button"
          className="ghost-button"
          disabled={busy}
          onClick={() => void vm.remove(id)}
          aria-label={`Confirm removing ${name}`}
        >
          Remove from list
        </button>
        <button
          type="button"
          className="ghost-button"
          onClick={() => setMode('view')}
        >
          Keep
        </button>
      </span>
    );
  return (
    <span className="admin-instances__buttons">
      <button
        type="button"
        className="ghost-button"
        disabled={busy}
        onClick={() => void vm.check(id)}
        aria-label={`Check ${name} now`}
      >
        {vm.busy === id ? 'Checking…' : 'Check now'}
      </button>
      <button
        type="button"
        className="ghost-button"
        disabled={busy}
        onClick={() => setMode('edit')}
        aria-label={`Edit ${name}`}
      >
        Edit
      </button>
      <button
        type="button"
        className="ghost-button"
        disabled={busy}
        onClick={() => setMode('remove')}
        aria-label={`Remove ${name}`}
      >
        Remove
      </button>
    </span>
  );
}

function Facts({ instance, now }: Readonly<{ instance: Instance; now: Date }>) {
  const facts: Array<[string, string]> = [
    ['Last answer', instance.answeredAt ? time(instance.answeredAt) : 'Never'],
    [
      'Up in 30 days',
      instance.upPercent === null
        ? 'Too early to say'
        : `${String(instance.upPercent)}%`,
    ],
  ];
  if (instance.state === 'working' && instance.runningSince)
    facts.push(['Running for', duration(instance.runningSince, now)]);
  if (instance.version) facts.push(['Version', versionText(instance.version)]);
  return (
    <dl>
      {facts.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function History({
  instance: { outages },
  now,
}: Readonly<{ instance: Instance; now: Date }>) {
  if (outages.length === 0)
    return <p className="admin-note">No down time recorded.</p>;
  return (
    <details>
      <summary>
        Down {outages.length} {outages.length === 1 ? 'time' : 'times'} in the
        last 90 days
      </summary>
      <ul className="admin-instances__history">
        {outages.map((outage) => (
          <li key={outage.startedAt}>
            <span>{outageText(outage, now)}</span>
            <span className="admin-note">{time(outage.startedAt)}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}
