'use client';

import './admin-users.css';

import Link from 'next/link';

import { PageTitle } from '@/shared/layout/page-strip';
import { APP_ROLE_LABELS, type AdminUsersPage } from '../../model/admin-types';
import { AdminError } from '../../views/admin-error';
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
  const about = [user.displayName, user.email].filter(Boolean).join(' · ');
  return (
    <tr>
      <td data-cell="user">
        <span className="admin-users__person">
          <span className="admin-users__initial" aria-hidden="true">
            {user.login.slice(0, 1).toUpperCase()}
          </span>
          <span className="admin-users__name">
            <Link
              href={`/admin/users/${user.id}`}
              aria-label={`View ${user.login}`}
            >
              {user.login}
            </Link>
            {about ? <span>{about}</span> : null}
          </span>
        </span>
      </td>
      <td data-cell="role">{APP_ROLE_LABELS[user.appRole]}</td>
      <td data-cell="number">
        <CellLabel>Projects</CellLabel>
        {user.projectCount}
      </td>
      <td data-cell="number">
        <CellLabel>Errors</CellLabel>
        {user.errorCount > 0 ? (
          <span className="status-chip status-chip-danger">
            {user.errorCount}
          </span>
        ) : (
          0
        )}
      </td>
      <td>
        <CellLabel>Joined</CellLabel>
        {JOINED.format(new Date(user.createdAt))}
      </td>
      <td>
        <span
          className={`status-chip ${user.archivedAt ? 'status-chip-amber' : 'status-chip-success'}`}
        >
          {user.archivedAt ? 'Archived' : 'Active'}
        </span>
      </td>
    </tr>
  );
}

function UsersTable({ page }: Readonly<{ page: AdminUsersPage }>) {
  return (
    <>
      <div className="admin-card admin-users__panel">
        <table className="admin-users__table">
          <thead>
            <tr>
              <th>User</th>
              <th>Role</th>
              <th data-cell="number">Projects</th>
              <th data-cell="number">Errors</th>
              <th>Joined</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {page.items.map((user) => (
              <UserRow key={user.id} user={user} />
            ))}
          </tbody>
        </table>
      </div>
      {page.items.length < page.total ? (
        <p className="admin-note admin-users__more">
          Showing {page.items.length} of {page.total}. Search to find someone
          else.
        </p>
      ) : null}
    </>
  );
}

function UsersContent({ vm }: Readonly<{ vm: AdminUsersViewModel }>) {
  if (vm.status === 'loading')
    return <p className="admin-text">Loading users…</p>;
  if (vm.error) {
    return (
      <AdminError message={vm.error}>
        <button className="error-retry-btn" type="button" onClick={vm.retry}>
          Retry
        </button>
      </AdminError>
    );
  }
  if (!vm.page?.items.length)
    return <p className="admin-card admin-empty">No users found.</p>;
  return <UsersTable page={vm.page} />;
}

export function AdminUsersView() {
  const vm = useAdminUsersViewModel();
  const total = vm.page?.total;
  return (
    <section aria-label="All users">
      <PageTitle>Admin</PageTitle>
      <div className="admin-head">
        <h2>
          {total === undefined
            ? 'Users'
            : `${String(total)} ${total === 1 ? 'user' : 'users'}`}
        </h2>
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
            placeholder="Search by name or email"
            aria-label="Search users"
          />
          <button type="submit" className="ghost-button">
            Search
          </button>
        </form>
      </div>
      <UsersContent vm={vm} />
    </section>
  );
}
