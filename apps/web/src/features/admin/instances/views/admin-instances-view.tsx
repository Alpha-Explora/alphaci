'use client';

import './admin-instances.css';

import { PageTitle } from '@/shared/layout/page-strip';
import { instancesSummary } from '../../model/instance-rules';
import { AdminError } from '../../views/admin-error';
import {
  useAdminInstancesViewModel,
  type AdminInstancesViewModel,
} from '../view-models/use-admin-instances-view-model';
import { InstanceForm } from './instance-form';
import { InstanceRow } from './instance-row';

export function AdminInstancesView() {
  const vm = useAdminInstancesViewModel();
  return (
    <section
      className="admin-instances"
      aria-labelledby="admin-instances-title"
    >
      <PageTitle>Admin</PageTitle>
      <div className="admin-head">
        <h2 id="admin-instances-title">{instancesSummary(vm.instances)}</h2>
      </div>
      <Content vm={vm} />
    </section>
  );
}

function Content({ vm }: Readonly<{ vm: AdminInstancesViewModel }>) {
  if (vm.status === 'loading') return <p className="admin-text">Loading…</p>;
  if (vm.status === 'closed')
    return (
      <p className="admin-card admin-empty">
        Only a super admin can see the instances.
      </p>
    );
  if (vm.status === 'off')
    return (
      <p className="admin-text">
        The server settings have the overview of instances turned off.
      </p>
    );
  if (vm.status === 'error')
    return (
      <AdminError message="Could not load the instances.">
        <button type="button" className="error-retry-btn" onClick={vm.retry}>
          Retry
        </button>
      </AdminError>
    );
  return (
    <>
      <p className="admin-text">
        Each instance is checked every minute. This page shows only whether it
        works, and nothing from inside it.
      </p>
      {vm.instances.length === 0 ? (
        <p className="admin-card admin-empty">
          No instances yet. Add the first one below.
        </p>
      ) : (
        <ul className="admin-card admin-instances__list">
          {vm.instances.map((instance) => (
            <InstanceRow key={instance.id} instance={instance} vm={vm} />
          ))}
        </ul>
      )}
      <div className="admin-card admin-instances__add">
        <h3>Add an instance</h3>
        <InstanceForm
          busy={vm.busy !== null}
          action={vm.busy === 'add' ? 'Checking…' : 'Add'}
          onSave={vm.add}
        />
      </div>
      {vm.error ? (
        <p className="error-text" role="alert">
          {vm.error}
        </p>
      ) : null}
      {vm.notice ? (
        <p className="admin-text" role="status">
          {vm.notice}
        </p>
      ) : null}
    </>
  );
}
