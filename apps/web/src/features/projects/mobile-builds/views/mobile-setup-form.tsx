'use client';

import { useState } from 'react';

import type { MobileBuildsResponse } from '@/shared/api/contracts';
import { appLabel, workflowName } from '../model/mobile-builds-rules';
import type { MobileBuildsViewModel } from '../view-models/use-mobile-builds-view-model';

export function MobileSetupForm({
  mobile,
  vm,
}: Readonly<{ mobile: MobileBuildsResponse; vm: MobileBuildsViewModel }>) {
  const [chosen, setChosen] = useState<string | null>(null);
  const app =
    mobile.apps.find((candidate) => candidate.path === chosen) ??
    mobile.apps[0];
  if (!app) return null;
  return (
    <>
      <div className="mobile-builds__setup">
        <p>
          There is no Android build yet. AlphaCI opens a pull request that adds
          the workflow.
        </p>
        {mobile.apps.length > 1 ? (
          <label className="mobile-builds__app">
            App to build
            <select
              value={app.path}
              disabled={vm.busy !== null}
              onChange={(event) => setChosen(event.target.value)}
            >
              {mobile.apps.map((candidate) => (
                <option key={candidate.path} value={candidate.path}>
                  {appLabel(candidate)}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <button
          type="button"
          className="primary-button"
          disabled={vm.busy !== null}
          onClick={() => void vm.setUp(app.path)}
        >
          {vm.busy === 'setup' ? 'Opening pull request…' : 'Set up builds'}
        </button>
      </div>
      {app.problems.length > 0 ? (
        <div className="mobile-builds__settings">
          <h3>Change in the app</h3>
          <p>The first APK fails without these. The pull request lists them.</p>
          <ul className="mobile-builds__problems">
            {app.problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {mobile.otherWorkflows.length > 0 ? (
        <div className="mobile-builds__settings">
          <h3>Other mobile workflows</h3>
          <p>Remove or disable these, or both will run.</p>
          <ul className="mobile-builds__problems">
            {mobile.otherWorkflows.map((path) => (
              <li key={path}>{workflowName(path)}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}
