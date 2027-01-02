'use client';

import './admin-system.css';

import { PageTitle } from '@/shared/layout/page-strip';
import type { NotificationSwitch } from '../../model/admin-types';
import { AdminError } from '../../views/admin-error';
import { useAdminSystemViewModel } from '../view-models/use-admin-system-view-model';

function lastChange(notifications: NotificationSwitch): string | null {
  if (!notifications.available)
    return 'The server settings have notifications turned off.';
  if (!notifications.changedAt) return null;
  const date = new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(notifications.changedAt));
  const by = notifications.changedBy ? ` by ${notifications.changedBy}` : '';
  return `Turned ${notifications.enabled ? 'on' : 'off'}${by}, ${date}`;
}

export function AdminSystemView() {
  const vm = useAdminSystemViewModel();
  return (
    <section className="admin-system" aria-labelledby="admin-system-title">
      <PageTitle>Admin</PageTitle>
      <div className="admin-head">
        <h2 id="admin-system-title">System</h2>
      </div>
      {vm.status === 'loading' ? <p className="admin-text">Loading…</p> : null}
      {vm.status === 'error' ? (
        <AdminError message="Could not load the system settings.">
          <button type="button" className="error-retry-btn" onClick={vm.retry}>
            Retry
          </button>
        </AdminError>
      ) : null}
      {vm.status === 'ready' && vm.notifications ? (
        <NotificationsRow
          notifications={vm.notifications}
          saving={vm.saving}
          onChange={(enabled) => void vm.setNotifications(enabled)}
        />
      ) : null}
      {vm.error ? (
        <p className="error-text" role="alert">
          {vm.error}
        </p>
      ) : null}
    </section>
  );
}

function NotificationsRow({
  notifications,
  saving,
  onChange,
}: Readonly<{
  notifications: NotificationSwitch;
  saving: boolean;
  onChange: (enabled: boolean) => void;
}>) {
  const on = notifications.available && notifications.enabled;
  const change = lastChange(notifications);
  return (
    <div className="admin-card admin-system__row">
      <div>
        <h3 id="notifications-switch">Notifications</h3>
        <p id="notifications-switch-about" className="admin-text">
          The Inbox and alerts, for everyone. What happens while this is off is
          not saved for later.
        </p>
        {change ? <p className="admin-note">{change}</p> : null}
      </div>
      <button
        type="button"
        role="switch"
        className="admin-system__switch"
        aria-checked={on}
        aria-labelledby="notifications-switch"
        aria-describedby="notifications-switch-about"
        disabled={saving || !notifications.available}
        onClick={() => onChange(!on)}
      >
        <span className="admin-system__track" aria-hidden="true" />
        <span aria-hidden="true">{on ? 'On' : 'Off'}</span>
      </button>
    </div>
  );
}
