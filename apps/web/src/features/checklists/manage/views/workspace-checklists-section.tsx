'use client';

import './checklist-manage.css';

import { LoadingRows } from '@/features/groups/workspace';

import Link from 'next/link';

import { projectRequirementsHref } from '../../model/checklist-rules';
import {
  useWorkspaceChecklistsViewModel,
  type WorkspaceChecklistsViewModel,
} from '../view-models/use-workspace-checklists-view-model';
import { BackIcon, PlusIcon } from './checklist-icons';
import { ChecklistDetail } from './checklist-detail';
import { ChecklistList } from './checklist-list';

function ListHead({
  vm,
  projectsHref,
}: Readonly<{ vm: WorkspaceChecklistsViewModel; projectsHref: string }>) {
  return (
    <div className="group-section-head">
      <h2 className="group-section-title">
        Checklist templates
        {vm.status === 'ready' ? (
          <span className="group-section-count">{vm.checklists.length}</span>
        ) : null}
      </h2>
      {vm.canManage && vm.checklists.length > 0 ? (
        <Link
          className="primary-button group-section-action"
          href={projectsHref}
        >
          <PlusIcon />
          Add requirements in a Project
        </Link>
      ) : null}
    </div>
  );
}

function SelectedChecklist({
  vm,
  workspaceId,
}: Readonly<{ vm: WorkspaceChecklistsViewModel; workspaceId: string }>) {
  return (
    <>
      <div className="group-section-head qa-subscreen-head">
        <button type="button" className="qa-back" onClick={vm.backToList}>
          <BackIcon />
          All checklists
        </button>
      </div>
      {vm.selected ? (
        <ChecklistDetail
          checklist={vm.selected}
          now={vm.now}
          workspaceId={workspaceId}
        />
      ) : (
        <LoadingRows rows={3} />
      )}
    </>
  );
}

export function WorkspaceChecklistsSection({
  workspaceId,
  initialChecklistId,
}: Readonly<{
  workspaceId: string;
  initialChecklistId?: string | null;
}>) {
  const vm = useWorkspaceChecklistsViewModel({
    workspaceId,
    enabled: Boolean(workspaceId),
    initialChecklistId,
  });

  if (vm.screen.kind === 'view') {
    return (
      <div className="qa-section">
        <SelectedChecklist vm={vm} workspaceId={workspaceId} />
      </div>
    );
  }

  const projectsHref = projectRequirementsHref(workspaceId);
  return (
    <div className="qa-section">
      <ListHead vm={vm} projectsHref={projectsHref} />
      <ChecklistList
        status={vm.status}
        error={vm.error}
        checklists={vm.checklists}
        canManage={vm.canManage}
        now={vm.now}
        showArchived={vm.showArchived}
        onShowArchivedChange={vm.setShowArchived}
        onOpen={vm.openChecklist}
        onRetry={vm.reload}
        projectsHref={projectsHref}
      />
    </div>
  );
}
