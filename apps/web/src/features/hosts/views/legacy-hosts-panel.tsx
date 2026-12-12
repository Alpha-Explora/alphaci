'use client';
import { useLegacyHostsViewModel } from '../view-models/use-legacy-hosts-view-model';

export function LegacyHostsPanel({ workspaceId }: { workspaceId: string }) {
  const state = useLegacyHostsViewModel(workspaceId);
  if (state.status === 'loading') return null;
  if (state.status === 'error')
    return (
      <section
        className="glass-panel team-detail-surface hosts"
        aria-label="Legacy hosts"
      >
        <p role="alert" className="hosts-alert">
          {state.message}
        </p>
      </section>
    );
  if (!state.hosts.length) return null;
  return (
    <section
      className="glass-panel team-detail-surface hosts"
      aria-label="Legacy hosts"
    >
      <header className="hosts__head">
        <div>
          <h2 className="hosts__title">Legacy hosts</h2>
          <p className="hosts-muted">
            These machines were registered with a project token. They still
            receive releases, but new ones can no longer be registered this way.
            To move one, add the machine as a host above, then assign it to the
            same environment in the project’s Hosting tab. The assignment
            replaces the token registration.
          </p>
        </div>
      </header>
      <ul className="hosts-list">
        {state.hosts.map((host) => (
          <li key={host.id} className="hosts-muted">
            <strong>{host.name}</strong>
            {' · '}
            {host.repoFullName ?? host.projectId}
            {' · '}
            {host.environmentSlug ?? host.environmentId}
            {' · '}
            token <code>{host.tokenPrefix}…</code>
            {' · '}
            registered {new Date(host.createdAt).toLocaleDateString()}
          </li>
        ))}
      </ul>
    </section>
  );
}
