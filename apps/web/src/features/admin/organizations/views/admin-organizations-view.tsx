'use client';

import './admin-organizations.css';

import { useState, type FormEvent } from 'react';

import type { GithubOrganization } from '../../model/admin-types';
import { ORGANIZATION_ACCESS } from '../../model/organization-rules';
import {
  useAdminOrganizationsViewModel,
  type AdminOrganizationsViewModel,
} from '../view-models/use-admin-organizations-view-model';

const CHECKED = new Intl.DateTimeFormat('en-PH', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

export function AdminOrganizationsView() {
  const vm = useAdminOrganizationsViewModel();
  return (
    <section className="admin-orgs" aria-labelledby="admin-orgs-title">
      <h1 id="admin-orgs-title">GitHub organizations</h1>
      <Content vm={vm} />
    </section>
  );
}

function Content({ vm }: Readonly<{ vm: AdminOrganizationsViewModel }>) {
  if (vm.status === 'loading')
    return <p className="admin-orgs__note">Loading…</p>;
  if (vm.status === 'off')
    return (
      <p className="admin-orgs__note">
        The server settings have more GitHub organizations turned off.
      </p>
    );
  if (vm.status === 'error' || !vm.organizations)
    return (
      <div className="admin-orgs__failed" role="alert">
        <p>Could not load the organizations.</p>
        <button type="button" className="ghost-button" onClick={vm.retry}>
          Retry
        </button>
      </div>
    );
  return (
    <>
      <p className="admin-orgs__intro">
        The organizations this AlphaCI may use. Workspaces and Projects cannot
        choose one yet, so everything still goes to the main organization.
      </p>
      <ul className="admin-orgs__list">
        {vm.organizations.items.map((organization) => (
          <OrganizationRow
            key={organization.id}
            organization={organization}
            vm={vm}
          />
        ))}
      </ul>
      <AddOrganization vm={vm} installUrl={vm.organizations.installUrl} />
      {vm.error ? (
        <p className="error-text" role="alert">
          {vm.error}
        </p>
      ) : null}
      {vm.notice ? (
        <p className="admin-orgs__note" role="status">
          {vm.notice}
        </p>
      ) : null}
    </>
  );
}

function OrganizationRow({
  organization,
  vm,
}: Readonly<{
  organization: GithubOrganization;
  vm: AdminOrganizationsViewModel;
}>) {
  const [confirming, setConfirming] = useState(false);
  const access = ORGANIZATION_ACCESS[organization.access];
  const { id, login } = organization;
  return (
    <li className="admin-orgs__row">
      <div className="admin-orgs__about">
        <h2>
          <a
            href={`https://github.com/${login}`}
            target="_blank"
            rel="noreferrer"
          >
            {login}
          </a>
          {organization.isMain ? (
            <span className="status-chip status-chip-muted">Main</span>
          ) : null}
          <span className={`status-chip status-chip-${access.tone}`}>
            {access.label}
          </span>
        </h2>
        {access.fix ? <p>{access.fix}</p> : null}
        {organization.checkedAt ? (
          <p className="admin-orgs__note">
            Checked {CHECKED.format(new Date(organization.checkedAt))}
          </p>
        ) : null}
      </div>
      <div className="admin-orgs__actions">
        {confirming ? (
          <>
            <button
              type="button"
              className="ghost-button"
              disabled={vm.busy !== null}
              onClick={() => void vm.remove(id)}
              aria-label={`Confirm removing ${login}`}
            >
              Remove from list
            </button>
            <button
              type="button"
              className="ghost-button"
              disabled={vm.busy !== null}
              onClick={() => setConfirming(false)}
            >
              Keep
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="ghost-button"
              disabled={vm.busy !== null}
              onClick={() => void vm.check(id)}
              aria-label={`Check ${login} again`}
            >
              {vm.busy === id ? 'Checking…' : 'Check again'}
            </button>
            {organization.isMain ? null : (
              <button
                type="button"
                className="ghost-button"
                disabled={vm.busy !== null}
                onClick={() => setConfirming(true)}
                aria-label={`Remove ${login}`}
              >
                Remove
              </button>
            )}
          </>
        )}
      </div>
    </li>
  );
}

function AddOrganization({
  vm,
  installUrl,
}: Readonly<{
  vm: AdminOrganizationsViewModel;
  installUrl: string | null;
}>) {
  const [name, setName] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (await vm.add(name)) setName('');
  };
  return (
    <form className="admin-orgs__add" onSubmit={(event) => void submit(event)}>
      <h2>Add an organization</h2>
      <ol>
        <li>
          {installUrl ? (
            <a href={installUrl} target="_blank" rel="noreferrer">
              Install the AlphaCI GitHub App
            </a>
          ) : (
            'Install the AlphaCI GitHub App'
          )}{' '}
          on the organization, with access to all repositories. An owner of the
          organization must do this.
        </li>
        <li>Enter its name here.</li>
      </ol>
      <p id="admin-orgs-one-instance">
        Use each organization in one AlphaCI only. This page cannot see what
        other AlphaCI instances use.
      </p>
      <div className="admin-orgs__field">
        <label htmlFor="admin-orgs-name">Organization name</label>
        <input
          id="admin-orgs-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="github.com/name"
          autoComplete="off"
          spellCheck={false}
          aria-describedby="admin-orgs-one-instance"
        />
        <button
          type="submit"
          className="primary-button"
          disabled={vm.busy !== null || !name.trim()}
        >
          {vm.busy === 'add' ? 'Adding…' : 'Add'}
        </button>
      </div>
    </form>
  );
}
