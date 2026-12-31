'use client';

import './admin-users.css';

import Link from 'next/link';

import { APP_ROLE_LABELS, type AdminUsersPage } from '../../model/admin-types';
import {
  useAdminUsersViewModel,
  type AdminUsersViewModel,
} from '../view-models/use-admin-users-view-model';

const JOINED = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium' });

function CellLabel({ children }: Readonly<{ children: string }>) {
  return (
    <span className="admin-users__label" aria-hidden="true">
      {children}
    </span>
  );
}

function UserRow({
  user,
}: Readonly<{ user: AdminUsersPage['items'][number] }>) {
  return (
    <tr>
      <td data-cell="user">
        <span className="admin-users__person">
          <strong>{user.login}</strong>
          <span>
            {user.displayName ?? '—'}
            {user.email ? ` · ${user.email}` : ''}
          </span>
        </span>
      </td>
      <td>{APP_ROLE_LABELS[user.appRole]}</td>
      <td>
        <CellLabel>Signs in with</CellLabel>
        {user.provider}
      </td>
      <td>
        <CellLabel>Projects</CellLabel>
        {user.projectCount}
      </td>
      <td>
        <CellLabel>Errors</CellLabel>
        <span
          className={`status-chip ${user.errorCount > 0 ? 'status-chip-danger' : 'status-chip-muted'}`}
        >
          {user.errorCount}
        </span>
      </td>
      <td>
        <CellLabel>Joined</CellLabel>
        {JOINED.format(new Date(user.createdAt))}
      </td>
      <td>
        <span
          className={`status-chip ${user.archivedAt ? 'status-chip-amber' : 'status-chip-success'}`}
        >
          {user.archivedAt ? 'archived' : 'active'}
        </span>
      </td>
      <td data-cell="view">
        <Link
          className="admin-users__view"
          href={`/admin/users/${user.id}`}
          aria-label={`View ${user.login}`}
        >
          View →
        </Link>
      </td>
    </tr>
  );
}

function UsersTable({ items }: Readonly<Pick<AdminUsersPage, 'items'>>) {
  return (
    <div className="glass-panel admin-users__panel">
      <table className="admin-users__table">
        <thead>
          <tr>
            <th>User</th>
            <th>Role</th>
            <th>Provider</th>
            <th>Projects</th>
            <th>Errors</th>
            <th>Joined</th>
            <th>Status</th>
            <th aria-label="Actions" />
          </tr>
        </thead>
        <tbody>
          {items.map((user) => (
            <UserRow key={user.id} user={user} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function UsersContent({ vm }: Readonly<{ vm: AdminUsersViewModel }>) {
  if (vm.status === 'loading')
    return <p className="admin-users__note">Loading users…</p>;
  if (vm.error) {
    return (
      <div className="error-inline glass-panel" role="alert">
        <span className="error-inline-icon" aria-hidden="true">
          !
        </span>
        <p className="error-inline-msg">{vm.error}</p>
        <button className="error-retry-btn" type="button" onClick={vm.retry}>
          Retry
        </button>
      </div>
    );
  }
  if (!vm.page?.items.length)
    return <p className="admin-users__note">No users found.</p>;
  return <UsersTable items={vm.page.items} />;
}

export function AdminUsersView() {
  const vm = useAdminUsersViewModel();
  const total = vm.page?.total;
  return (
    <section aria-label="All users">
      <div className="admin-users__head">
        <h1>
          {total === undefined
            ? 'Users'
            : `${String(total)} ${total === 1 ? 'user' : 'users'}`}
        </h1>
        <form
          className="admin-users__search"
          onSubmit={(event) => {
            event.preventDefault();
            vm.submitSearch();
          }}
        >
          <input
            type="search"
            value={vm.search}
            onChange={(event) => vm.setSearch(event.target.value)}
            placeholder="Search login, name, email…"
            aria-label="Search users"
          />
          <button type="submit" className="primary-button">
            Search
          </button>
        </form>
      </div>
      <UsersContent vm={vm} />
    </section>
  );
}
