'use client';

import { useState } from 'react';

import type { MobileApp, MobileBuildsResponse } from '@/shared/api/contracts';
import { appLabel, workflowName } from '../model/mobile-builds-rules';
import type { MobileBuildsViewModel } from '../view-models/use-mobile-builds-view-model';

function SetupNotes({
  title,
  hint,
  items,
}: Readonly<{ title: string; hint: string; items: readonly string[] }>) {
  if (items.length === 0) return null;
  return (
    <div className="mobile-builds__settings">
      <h3>{title}</h3>
      <p>{hint}</p>
      <ul className="mobile-builds__problems">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

function AppChecks({ app }: Readonly<{ app: MobileApp }>) {
  return (
    <>
      <SetupNotes
        title="Change in the app"
        hint="The first APK fails without these. The pull request lists them."
        items={app.problems}
      />
      <p className="mobile-builds__checked">
        {app.problems.length === 0 ? 'Nothing to change was found. ' : null}
        {app.securityChecked
          ? null
          : 'Security issues in packages could not be checked. '}
        The pull request runs the app&apos;s own tests.
      </p>
      <SetupNotes
        title="Other app settings"
        hint="The app also reads these. Set them in the GitHub variables MOBILE_ENV_DEV, MOBILE_ENV_UAT and MOBILE_ENV_MAIN, one NAME=value a line. Anyone can read them in the app."
        items={app.settings}
      />
    </>
  );
}

function Choice({
  label,
  value,
  options,
  disabled,
  onChoose,
}: Readonly<{
  label: string;
  value: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  disabled: boolean;
  onChoose: (value: string) => void;
}>) {
  if (options.length < 2) return null;
  return (
    <label className="mobile-builds__app">
      {label}
      <select
        value={value}
        disabled={disabled}
        onChange={(event) => onChoose(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function MobileSetupForm({
  mobile,
  vm,
}: Readonly<{ mobile: MobileBuildsResponse; vm: MobileBuildsViewModel }>) {
  const [chosen, setChosen] = useState<string | null>(null);
  const app =
    mobile.apps.find((candidate) => candidate.path === chosen) ??
    mobile.apps[0];
  const busy = vm.busy !== null;
  return (
    <>
      <div className="mobile-builds__setup">
        <p>
          {app
            ? 'There is no Android build yet. AlphaCI opens a pull request that adds the workflow.'
            : 'No Expo or React Native app was found on this branch. Choose another one.'}
        </p>
        <Choice
          label="Start dev from"
          value={mobile.sourceBranch ?? ''}
          options={mobile.branches.map((name) => ({
            value: name,
            label: name,
          }))}
          disabled={busy}
          onChoose={(branch) => void vm.chooseBranch(branch)}
        />
        <Choice
          label="App to build"
          value={app?.path ?? ''}
          options={mobile.apps.map((candidate) => ({
            value: candidate.path,
            label: appLabel(candidate),
          }))}
          disabled={busy}
          onChoose={setChosen}
        />
        {app ? (
          <button
            type="button"
            className="primary-button"
            disabled={busy}
            onClick={() => void vm.setUp(app.path)}
          >
            {vm.busy === 'setup' ? 'Opening pull request…' : 'Set up builds'}
          </button>
        ) : null}
      </div>
      {app ? <AppChecks app={app} /> : null}
      <SetupNotes
        title="Other mobile workflows"
        hint="Remove or disable these, or both will run."
        items={mobile.otherWorkflows.map(workflowName)}
      />
    </>
  );
}
