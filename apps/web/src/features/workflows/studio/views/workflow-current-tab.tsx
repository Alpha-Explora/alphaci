'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';

import type { ReactNode } from 'react';

import type { CreateProjectResult } from '@/shared/api/contracts';
import { PageActions, PageTitle } from '@/shared/layout/page-strip';
import { WorkflowStageList } from '@/features/projects/detail';
import { DeploymentProvisioningSummary } from './setup-result-panel';
import { FlowExplainer } from '@/features/guide/overview';
import {
  ProjectExplorerHost,
  ProjectsLayoutSwitch,
} from '@/features/teams/project-folders';
import { importRepositoriesHref } from '@/features/groups';
import { useCapabilities } from '@/features/capabilities/current';
import {
  GROUPS_LOAD_ERROR,
  useCurrentProjectsViewModel,
} from '../view-models/use-current-projects-view-model';
import './current-projects.css';
import { GuideIcon, PlusIcon } from './studio-icons';

interface HeaderActionsProps {
  canImport?: boolean;
  onGuestCreate?: () => void;
  onStartGuide?: () => void;
}

interface WorkflowCurrentTabProps extends HeaderActionsProps {
  latestResult: CreateProjectResult | null;
  loadingProjects: boolean;
  onOpenSetup: () => void;
  canCreateProjects?: boolean;
  guest?: boolean;
}

const pageVariants = {
  hidden: { opacity: 0, y: 12 },
  show: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring' as const, stiffness: 280, damping: 22 },
  },
};

function LatestResultBanner({
  latestResult,
}: Readonly<{ latestResult: CreateProjectResult }>) {
  return (
    <div className="latest-result-banner glass-panel">
      <div className="latest-result-banner__header">
        <span className="latest-result-banner__dot" aria-hidden="true" />
        <p className="eyebrow latest-result-banner__eyebrow">
          Project Created Successfully
        </p>
        <span className="latest-result-banner__sep" aria-hidden="true">
          ·
        </span>
        <span className="latest-result-banner__repo">
          {latestResult.repoFullName}
        </span>
      </div>

      <div className="result-branches latest-result-banner__chips">
        <span className="branch-chip">{latestResult.status}</span>
        <span className="branch-chip">{latestResult.projectTypeId}</span>
        <span className="branch-chip">{latestResult.workflowRecipeId}</span>
        {latestResult.branchesCreated.map((branch) => (
          <span key={branch} className="branch-chip branch-chip--mono">
            {branch}
          </span>
        ))}
      </div>

      <p className="latest-result-banner__meta">
        Workflow file:{' '}
        <strong className="latest-result-banner__filename">
          {latestResult.outputFileName}
        </strong>
        <code className="latest-result-banner__sha-plain">
          {latestResult.githubCommitSha.slice(0, 10)}
        </code>
      </p>

      <WorkflowStageList files={latestResult.workflowFiles} />
      <DeploymentProvisioningSummary
        result={latestResult.deploymentProvisioning}
      />

      <div className="latest-result-banner__actions">
        <Link
          className="latest-result-banner__action-btn latest-result-banner__action-btn--primary"
          href={`/projects/${encodeURIComponent(latestResult.id)}`}
        >
          Open Project
        </Link>
        <Link
          className="latest-result-banner__action-btn"
          href={`/projects/${encodeURIComponent(latestResult.id)}#pipeline`}
        >
          Pipeline runs
        </Link>
      </div>

      <p className="latest-result-banner__footer">
        Workflow committed to{' '}
        <code className="file-path-label">{latestResult.workflowPath}</code> on{' '}
        <code className="file-path-label">main</code>. Push to{' '}
        <code className="file-path-label">test</code> to trigger your first CI
        run.
      </p>
    </div>
  );
}

function noTeamLine(canCreateProjects: boolean, guest: boolean): string {
  if (guest) return 'Projects live inside a team. Sign up to create one. ';
  return canCreateProjects
    ? 'Add a team with the + on the far left, then create its first Project. '
    : 'Projects are created by Product owners. Once one is added to your team it appears here. ';
}

function CurrentTabEmptyState({
  onOpenSetup,
  canCreateProjects,
  guest,
}: Readonly<{
  onOpenSetup: () => void;
  canCreateProjects: boolean;
  guest: boolean;
}>) {
  return (
    <div
      className="glass-panel"
      style={{
        padding: '2.5rem 1.5rem',
        textAlign: 'center',
        background: 'color-mix(in srgb, var(--tint-shade) 30%, transparent)',
        display: 'flex',
        flexDirection: 'column',
        gap: '1.5rem',
        alignItems: 'center',
      }}
    >
      <div>
        <p
          style={{
            color: 'var(--text-primary)',
            margin: '0 0 0.5rem',
            fontSize: '0.95rem',
            fontWeight: 700,
          }}
        >
          No groups or projects yet.
        </p>
        <p
          style={{
            color: 'var(--text-secondary)',
            margin: 0,
            fontSize: '0.85rem',
            maxWidth: '32rem',
          }}
        >
          {noTeamLine(canCreateProjects, guest)}
          ALPHACI provisions the repository and commits a workflow that runs
          through the gated stages below on every change. Open the{' '}
          <Link href="/guide" className="inline-link">
            guide
          </Link>{' '}
          to see how it all fits together.
        </p>
      </div>
      <div
        style={{
          width: '100%',
          maxWidth: '32rem',
          padding: '1rem',
          borderRadius: 'var(--radius-card)',
          background: 'rgba(255, 255, 255, 0.02)',
          border: '1px solid var(--border-soft)',
        }}
      >
        <FlowExplainer variant="compact" />
      </div>
      {guest ? (
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button
            className="ghost-button"
            type="button"
            onClick={onOpenSetup}
            style={{
              padding: '0.6rem 1.4rem',
              fontSize: '0.88rem',
              minHeight: '2.5rem',
            }}
          >
            Create a project
          </button>
        </div>
      ) : null}
    </div>
  );
}

function CurrentProjectsHeader({
  count,
  actions,
  createProject = null,
  importHref = null,
}: Readonly<{
  count: number | null;
  actions: HeaderActionsProps;
  createProject?: (() => void) | null;
  importHref?: string | null;
}>) {
  const { onGuestCreate, onStartGuide } = actions;
  const create = onGuestCreate ?? createProject;
  return (
    <>
      <PageTitle className="workflow-page-title">
        <span className="current-projects-title" data-tour="projects-list">
          Projects
          {count === null ? null : (
            <span
              className="group-section-count"
              aria-label={`${count} ${count === 1 ? 'Project' : 'Projects'}`}
            >
              {count}
            </span>
          )}
        </span>
      </PageTitle>
      <PageActions className="current-projects-actions">
        {count ? <ProjectsLayoutSwitch /> : null}
        {onStartGuide ? (
          <button
            type="button"
            className="ghost-button"
            aria-label="Show guided tour for Current Projects"
            onClick={onStartGuide}
          >
            <GuideIcon />
            Show guide
          </button>
        ) : null}
        {importHref ? (
          <Link className="ghost-button" href={importHref}>
            Import
          </Link>
        ) : null}
        {create ? (
          <button
            type="button"
            className="primary-button"
            data-testid="create-project-button"
            onClick={create}
          >
            <PlusIcon />
            Create project
          </button>
        ) : null}
      </PageActions>
    </>
  );
}

function GroupsLoadError({ onRetry }: Readonly<{ onRetry: () => void }>) {
  return (
    <div className="error-inline" role="alert">
      <span className="error-inline-icon" aria-hidden="true">
        ⚠
      </span>
      <p className="error-inline-msg">{GROUPS_LOAD_ERROR}</p>
      <button type="button" className="ghost-button" onClick={onRetry}>
        Retry
      </button>
    </div>
  );
}

function TeamProjects({
  team,
  linkedFolderId,
  opensNewProject,
  actions,
}: Readonly<{
  team: { id: string; name: string };
  linkedFolderId: string | null;
  opensNewProject: boolean;
  actions: HeaderActionsProps;
}>) {
  const { qaChecklistsEnabled } = useCapabilities();
  return (
    <ProjectExplorerHost
      groupId={team.id}
      groupName={team.name}
      qaChecklistsEnabled={qaChecklistsEnabled}
      initialFolderId={linkedFolderId}
      openNewProjectOnArrival={opensNewProject}
    >
      {(explorer): ReactNode => (
        <>
          {explorer.folderOpen ? null : (
            <CurrentProjectsHeader
              count={explorer.count}
              actions={actions}
              createProject={explorer.createProject}
              importHref={
                actions.canImport ? importRepositoriesHref(team.id) : null
              }
            />
          )}
          <motion.div variants={pageVariants} initial="hidden" animate="show">
            {explorer.panel}
          </motion.div>
        </>
      )}
    </ProjectExplorerHost>
  );
}

function CurrentTabSkeleton() {
  return (
    <div className="repo-grid">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="skeleton-card glass-panel"
          style={{
            minHeight: '12rem',
            background:
              'color-mix(in srgb, var(--tint-shade) 30%, transparent)',
            animation: 'state-pulse 1.5s infinite',
          }}
        />
      ))}
    </div>
  );
}

function CurrentTabContent({
  vm,
  onOpenSetup,
  actions,
  canCreateProjects,
  guest,
}: Readonly<{
  vm: ReturnType<typeof useCurrentProjectsViewModel>;
  onOpenSetup: () => void;
  actions: HeaderActionsProps;
  canCreateProjects: boolean;
  guest: boolean;
}>) {
  if (vm.status === 'error' || !vm.team) {
    return (
      <>
        <CurrentProjectsHeader count={null} actions={actions} />
        {vm.status === 'error' ? (
          <GroupsLoadError onRetry={vm.retry} />
        ) : (
          <CurrentTabEmptyState
            onOpenSetup={onOpenSetup}
            canCreateProjects={canCreateProjects}
            guest={guest}
          />
        )}
      </>
    );
  }
  return (
    <TeamProjects
      key={vm.team.id}
      team={vm.team}
      linkedFolderId={vm.linkedFolderId}
      opensNewProject={vm.opensNewProject}
      actions={actions}
    />
  );
}

export function WorkflowCurrentTab({
  latestResult,
  loadingProjects,
  onOpenSetup,
  canCreateProjects = false,
  guest = false,
  onGuestCreate,
  onStartGuide,
  canImport = false,
}: Readonly<WorkflowCurrentTabProps>) {
  const vm = useCurrentProjectsViewModel({ loadingProjects });
  const actions: HeaderActionsProps = {
    canImport,
    onGuestCreate,
    onStartGuide,
  };

  return (
    <motion.section
      className="tab-content-panel"
      id="workflow-panel-current"
      aria-label="Current projects"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      style={{
        background: 'transparent',
        border: 'none',
        boxShadow: 'none',
        padding: 0,
      }}
    >
      {latestResult ? <LatestResultBanner latestResult={latestResult} /> : null}
      {vm.status === 'loading' ? (
        <CurrentTabSkeleton />
      ) : (
        <div className="project-detail-panel project-detail-panel--page current-projects-page">
          <CurrentTabContent
            vm={vm}
            onOpenSetup={onOpenSetup}
            actions={actions}
            canCreateProjects={canCreateProjects}
            guest={guest}
          />
        </div>
      )}
    </motion.section>
  );
}
