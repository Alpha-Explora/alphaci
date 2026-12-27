'use client';

import './delivery-project.css';

import type { ReactNode } from 'react';
import Link from 'next/link';
import {
  useGroupDeliveryProjectRouteViewModel,
  type HierarchyRepository,
  type ResourceState,
} from '@/features/groups';
import {
  HierarchyPageShell,
  LifecycleStatusBadge,
  RepositoryTable,
} from '@/features/groups/workspace';
import {
  Breadcrumb,
  LoadingRows,
  PageHeader,
  ResourceBoundary,
  SectionHeader,
} from '@/features/groups/workspace';

import { IterationHeader } from '@/features/checklists/iteration';
import { ProjectStories } from '@/features/checklists/board';

import { useDeliveryProjectViewModel } from '../view-models/use-delivery-project-view-model';
import type { AppRole } from '@/shared/api/contracts';
import { ProjectMembersSection } from '../../project-members';
import { groupDisplayName } from '../../model/groups-rules';
import { canManageProjectMembers } from '../../model/project-members-rules';
import {
  createRepositoryHref,
  importRepositoriesHref,
} from '../../model/repository-links';

function HierarchyNotReady({
  crumb,
  state,
  onRetry,
  notFoundTitle,
  notFoundMessage,
}: Readonly<{
  crumb: string;
  state: ResourceState;
  onRetry: () => void;
  notFoundTitle: string;
  notFoundMessage: string;
}>) {
  return (
    <>
      <Breadcrumb
        items={[{ label: 'Projects', href: '/workflows' }, { label: crumb }]}
      />
      <ResourceBoundary
        state={state}
        onRetry={onRetry}
        notFoundTitle={notFoundTitle}
        notFoundMessage={notFoundMessage}
      />
    </>
  );
}

function emptyRepositoriesMessage(
  canCreate: boolean,
  appRole: AppRole | null,
): string {
  if (canCreate)
    return 'Create a repository with its pipeline and hosting, or add one you already have.';
  if (canManageProjectMembers(appRole))
    return 'No repositories in this Project yet. Developers add them.';
  return "You don't have access to any repositories in this delivery project yet.";
}

function DeliveryProjectRepositories({
  groupId,
  status,
  repositories,
  canManage,
  appRole,
  createButton,
  onRetry,
}: Readonly<{
  groupId: string;
  status: ResourceState;
  repositories: HierarchyRepository[];
  canManage: boolean;
  appRole: AppRole | null;
  createButton: ReactNode;
  onRetry: () => void;
}>) {
  if (status === 'ready') {
    return (
      <>
        <SectionHeader title="Repositories" count={repositories.length} />
        <RepositoryTable groupId={groupId} repositories={repositories} />
      </>
    );
  }
  if (status === 'loading') {
    return <LoadingRows rows={2} />;
  }
  return (
    <ResourceBoundary
      state={status}
      onRetry={onRetry}
      emptyTitle="No repositories yet"
      emptyMessage={emptyRepositoriesMessage(canManage, appRole)}
      emptyAction={createButton}
    />
  );
}

function boardHref(
  repositories: ReadonlyArray<HierarchyRepository>,
): string | null {
  const linked = repositories.find(
    ({ provisionedProjectId }) => provisionedProjectId,
  );
  return linked?.provisionedProjectId
    ? `/projects/${encodeURIComponent(linked.provisionedProjectId)}#board`
    : null;
}

function DeliveryProjectDetail({
  groupId,
  deliveryProjectId,
}: Readonly<{ groupId: string; deliveryProjectId: string }>) {
  const vm = useDeliveryProjectViewModel(groupId, deliveryProjectId);

  if (vm.status !== 'ready' || !vm.project) {
    return (
      <HierarchyNotReady
        crumb="Delivery project"
        state={vm.status}
        onRetry={vm.reload}
        notFoundTitle="Delivery project not found"
        notFoundMessage="This delivery project doesn't exist, or you're not a member of its group."
      />
    );
  }

  const project = vm.project;
  const createButton = vm.canCreateRepository ? (
    <span className="delivery-project-add">
      <Link
        className="ghost-button"
        href={importRepositoriesHref(groupId, project.id)}
      >
        Add existing
      </Link>
      <Link
        className="primary-button"
        href={createRepositoryHref(groupId, project.id)}
      >
        Create repository
      </Link>
    </span>
  ) : undefined;

  return (
    <>
      <Breadcrumb
        items={[
          { label: 'Projects', href: '/workflows' },
          { label: groupDisplayName(vm.group), href: `/groups/${groupId}` },
          { label: 'Projects', href: `/groups/${groupId}/systems` },
          { label: project.name },
        ]}
      />
      <PageHeader
        title={project.name}
        subtitle={project.description ?? undefined}
        actions={
          <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
            <LifecycleStatusBadge status={project.status} />
            {vm.canReopen && (
              <button
                type="button"
                className="ghost-button"
                disabled={vm.reopening}
                onClick={() => void vm.reopen()}
              >
                {vm.reopening ? 'Reopening…' : 'Reopen Project'}
              </button>
            )}
            <IterationHeader
              deliveryProjectId={project.id}
              enabled={vm.qaEnabled}
              appRole={vm.appRole}
            />
            {createButton}
          </div>
        }
      />
      {vm.reopenError && (
        <p role="alert" className="error-text">
          {vm.reopenError}
        </p>
      )}

      <DeliveryProjectRepositories
        groupId={groupId}
        status={vm.repositoriesStatus}
        repositories={vm.repositories}
        canManage={vm.canCreateRepository}
        appRole={vm.appRole}
        createButton={createButton}
        onRetry={vm.reloadRepositories}
      />

      <ProjectMembersSection
        groupId={groupId}
        deliveryProjectId={project.id}
        appRole={vm.appRole}
      />

      {vm.qaEnabled ? (
        <>
          <SectionHeader title="Features and stories" />
          <div className="delivery-project-qa">
            <ProjectStories
              boardHref={boardHref(vm.repositories)}
              deliveryProjectId={project.id}
              appRole={vm.appRole}
            />
          </div>
        </>
      ) : null}
    </>
  );
}

export function DeliveryProjectView() {
  const { groupId, deliveryProjectId } =
    useGroupDeliveryProjectRouteViewModel();
  return (
    <HierarchyPageShell>
      {() => (
        <DeliveryProjectDetail
          groupId={groupId}
          deliveryProjectId={deliveryProjectId}
        />
      )}
    </HierarchyPageShell>
  );
}
