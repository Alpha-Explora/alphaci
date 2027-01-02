'use client';

import './admin-user-detail.css';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import type { ReactNode } from 'react';

import { useAdminContext } from '@/features/admin/users';
import {
  SPECIAL_ACCESS,
  SPECIAL_ACCESS_LABELS,
} from '@/shared/api/special-access';
import { PageTitle } from '@/shared/layout/page-strip';

import { ROLE_ABOUT, ROLE_ORDER } from '../../model/admin-rules';
import { APP_ROLE_LABELS, type AppRole } from '../../model/admin-types';
import { AdminError } from '../../views/admin-error';
import { SuperAdminControl } from './super-admin-control';
import {
  useAdminUserDetailViewModel,
  type AdminUserDetailViewModel,
} from '../view-models/use-admin-user-detail-view-model';

type UserDetail = NonNullable<AdminUserDetailViewModel['detail']>;

const PATH = [{ label: 'Admin', href: '/admin' }];
const DAY = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium' });
const TIME = new Intl.DateTimeFormat('en-PH', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

const time = (iso: string) => TIME.format(new Date(iso));

export function AdminUserDetailView() {
  const { id } = useParams<{ id: string }>();
  const vm = useAdminUserDetailViewModel(id);

  return (
    <section aria-label="User detail" className="admin-user">
      <PageTitle path={PATH}>{vm.detail?.login ?? 'User'}</PageTitle>
      <UserContent vm={vm} />
    </section>
  );
}

function UserContent({ vm }: Readonly<{ vm: AdminUserDetailViewModel }>) {
  if (vm.status === 'loading' && !vm.detail)
    return <p className="admin-text">Loading user…</p>;
  if (vm.error || !vm.detail)
    return (
      <AdminError message={vm.error ?? 'User not found.'}>
        <Link className="error-retry-btn" href="/admin">
          Back to users
        </Link>
      </AdminError>
    );
  return (
    <>
      <UserHeader detail={vm.detail} />
      <div className="admin-user__access">
        <RoleCard detail={vm.detail} vm={vm} />
        <SpecialAccessCard vm={vm} />
      </div>
      <UserHistory detail={vm.detail} />
    </>
  );
}

function UserHeader({ detail }: Readonly<{ detail: UserDetail }>) {
  const about = [detail.displayName, detail.email].filter(Boolean).join(' · ');
  const facts: Array<[string, string]> = [
    [
      'Signs in with',
      detail.provider === 'github' ? 'GitHub' : detail.provider,
    ],
    ['Joined', DAY.format(new Date(detail.createdAt))],
    [
      'Last sign-in',
      detail.lastLoginAt ? time(detail.lastLoginAt) : 'Not recorded',
    ],
    ['User ID', detail.id],
  ];
  if (detail.subscription)
    facts.push([
      'Plan',
      `${detail.subscription.plan}, ${detail.subscription.status}`,
    ]);
  return (
    <header className="admin-user__header">
      <div>
        <h2>
          {detail.login}
          {detail.archivedAt ? (
            <span className="status-chip status-chip-amber">Archived</span>
          ) : null}
        </h2>
        {about ? <p className="admin-text">{about}</p> : null}
      </div>
      <dl>
        {facts.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </header>
  );
}

function roleLock(
  detail: UserDetail,
  currentUserId: string,
  isSuperAdmin: boolean,
): string | null {
  if (detail.id === currentUserId) return 'You cannot change your own role.';
  if (!isSuperAdmin && detail.appRole === 'admin')
    return 'Only the super-admin can change the role of an Admin.';
  return null;
}

function RoleCard({
  detail,
  vm,
}: Readonly<{ detail: UserDetail; vm: AdminUserDetailViewModel }>) {
  const { currentUserId, isSuperAdmin } = useAdminContext();
  const lock = roleLock(detail, currentUserId, isSuperAdmin);
  const manual = detail.appRoleSource === 'manual';
  return (
    <div className="admin-card admin-user__card">
      <h3>Role</h3>
      <div className="admin-user__role">
        <select
          aria-label="Global role"
          value={detail.appRole}
          disabled={vm.roleBusy || lock !== null}
          onChange={(event) => void vm.setRole(event.target.value as AppRole)}
        >
          {ROLE_ORDER.map((role) => (
            <option
              key={role}
              value={role}
              disabled={
                role === 'admin' && !isSuperAdmin && detail.appRole !== 'admin'
              }
            >
              {APP_ROLE_LABELS[role]}
            </option>
          ))}
        </select>
        {manual && detail.id !== currentUserId ? (
          <button
            type="button"
            className="ghost-button"
            disabled={vm.roleBusy || lock !== null}
            onClick={() => void vm.resetRoleToGithub()}
          >
            Use the GitHub team
          </button>
        ) : null}
      </div>
      <p className="admin-text">{ROLE_ABOUT[detail.appRole]}</p>
      <p className="admin-note">
        {manual
          ? 'Set here by an admin. Changes to GitHub teams do not affect it.'
          : 'Follows the GitHub teams. Choosing a role here stops that for this person.'}
      </p>
      {lock ? <p className="admin-note">{lock}</p> : null}
      {vm.roleMessage ? (
        <p className="admin-text" role="status">
          {vm.roleMessage}
        </p>
      ) : null}
      {isSuperAdmin ? (
        <SuperAdminControl
          detail={detail}
          isSelf={detail.id === currentUserId}
        />
      ) : null}
    </div>
  );
}

function SpecialAccessCard({ vm }: Readonly<{ vm: AdminUserDetailViewModel }>) {
  const { isSuperAdmin } = useAdminContext();
  return (
    <div
      className="admin-card admin-user__card"
      role="group"
      aria-labelledby="admin-special-access"
    >
      <h3 id="admin-special-access">Special access</h3>
      {SPECIAL_ACCESS.map((grant) => {
        const locked = grant === 'deployment_override' && !isSuperAdmin;
        return (
          <label key={grant} className="admin-user__grant">
            <input
              type="checkbox"
              checked={vm.specialAccess.includes(grant)}
              disabled={vm.accessBusy || locked}
              onChange={(event) =>
                void vm.toggleSpecialAccess(grant, event.target.checked)
              }
            />
            <span>
              <strong>{SPECIAL_ACCESS_LABELS[grant].title}</strong>
              <span className="admin-note">
                {SPECIAL_ACCESS_LABELS[grant].description}
                {locked ? ' Only the super-admin can change this.' : ''}
              </span>
            </span>
          </label>
        );
      })}
      {vm.accessMessage ? (
        <p className="admin-text" role="status">
          {vm.accessMessage}
        </p>
      ) : null}
    </div>
  );
}

function UserHistory({ detail }: Readonly<{ detail: UserDetail }>) {
  return (
    <div className="admin-user__history">
      <HistoryCard
        title="Recent errors"
        empty="No recent failures."
        rows={detail.recentErrors.map((error) => ({
          id: error.id,
          name: error.repo_full_name,
          note: `${error.branch} · ${time(error.created_at)}`,
          chip: { label: error.stage, tone: 'danger' },
        }))}
      />
      <HistoryCard
        title="Repositories"
        empty="No repositories."
        rows={detail.projects.map((project) => ({
          id: project.id,
          name: project.repo_full_name,
          note: project.is_example
            ? `Example · ${time(project.created_at)}`
            : time(project.created_at),
          chip: {
            label: project.status,
            tone: project.status === 'provisioned' ? 'success' : 'muted',
          },
        }))}
      />
      <HistoryCard
        title="Generated workflows"
        empty="No workflows generated."
        rows={detail.workflows.map((workflow) => ({
          id: workflow.id,
          name: workflow.service_name,
          note: `${workflow.stack} · ${time(workflow.created_at)}`,
        }))}
      />
      <HistoryCard
        title="Activity"
        empty="No recent activity."
        rows={detail.recentActivity.map((activity) => ({
          id: activity.id,
          name: activity.message || activity.event_code,
          note: time(activity.created_at),
        }))}
      />
    </div>
  );
}

interface HistoryRow {
  id: string;
  name: ReactNode;
  note: string;
  chip?: { label: string; tone: 'danger' | 'success' | 'muted' };
}

function HistoryCard({
  title,
  empty,
  rows,
}: Readonly<{ title: string; empty: string; rows: HistoryRow[] }>) {
  return (
    <div className="admin-card admin-user__card">
      <h3>
        {title}
        {rows.length > 0 ? (
          <span className="admin-user__count">{rows.length}</span>
        ) : null}
      </h3>
      {rows.length === 0 ? (
        <p className="admin-note">{empty}</p>
      ) : (
        <ul className="admin-user__rows">
          {rows.map((row) => (
            <li key={row.id}>
              <span>
                <span>{row.name}</span>
                <span className="admin-note">{row.note}</span>
              </span>
              {row.chip ? (
                <span className={`status-chip status-chip-${row.chip.tone}`}>
                  {row.chip.label}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
