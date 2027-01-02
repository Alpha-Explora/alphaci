'use client';

import { useState } from 'react';

import type { AdminUserDetail } from '../../model/admin-types';
import {
  useSuperAdminViewModel,
  type SuperAdminViewModel,
} from '../view-models/use-super-admin-view-model';

export function SuperAdminControl({
  detail,
  isSelf,
}: Readonly<{ detail: AdminUserDetail; isSelf: boolean }>) {
  const vm = useSuperAdminViewModel(detail.id);
  return (
    <div
      className="admin-user__super"
      role="group"
      aria-labelledby="admin-super-admin"
    >
      <h3 id="admin-super-admin">
        Super admin
        {vm.isOn ? (
          <span className="status-chip status-chip-brand">On</span>
        ) : null}
      </h3>
      <p className="admin-note">
        Has full access, and is the only one who can change Admins and give or
        remove this role.
      </p>
      <Control detail={detail} isSelf={isSelf} vm={vm} />
      {vm.message ? (
        <p className="admin-text" role="status">
          {vm.message}
        </p>
      ) : null}
    </div>
  );
}

function Control({
  detail,
  isSelf,
  vm,
}: Readonly<{
  detail: AdminUserDetail;
  isSelf: boolean;
  vm: SuperAdminViewModel;
}>) {
  const [confirming, setConfirming] = useState(false);
  if (vm.failed)
    return (
      <div className="admin-user__role">
        <p className="admin-text">Could not check this role.</p>
        <button type="button" className="ghost-button" onClick={vm.retry}>
          Retry
        </button>
      </div>
    );
  if (vm.isOn === null) return <p className="admin-note">Checking…</p>;
  if (isSelf)
    return <p className="admin-note">You cannot change this for yourself.</p>;
  if (!vm.isOn && detail.archivedAt)
    return (
      <p className="admin-note">An archived account cannot get this role.</p>
    );

  const isOn = vm.isOn;
  if (!confirming)
    return (
      <div className="admin-user__role">
        <button
          type="button"
          className="ghost-button"
          disabled={vm.busy}
          onClick={() => setConfirming(true)}
        >
          {isOn ? 'Remove super admin' : 'Make super admin'}
        </button>
      </div>
    );
  return (
    <>
      <p className="admin-text">
        {isOn
          ? `${detail.login} will no longer be a super admin.`
          : `${detail.login} will be able to change every Admin, including you.`}
      </p>
      <div className="admin-user__role">
        <button
          type="button"
          className="primary-button"
          disabled={vm.busy}
          onClick={() => {
            setConfirming(false);
            void vm.change(!isOn);
          }}
        >
          {isOn ? 'Yes, remove it' : 'Yes, make super admin'}
        </button>
        <button
          type="button"
          className="ghost-button"
          onClick={() => setConfirming(false)}
        >
          Cancel
        </button>
      </div>
    </>
  );
}
