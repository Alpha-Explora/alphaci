'use client';

import './checklist-manage.css';

import type { ReactNode } from 'react';

import { LoadingRows } from '@/features/groups/workspace';

import Link from 'next/link';

import { projectRequirementsHref } from '../../model/checklist-rules';
import type { ChecklistShareTarget } from '../../model/checklist-types';
import {
  useWorkspaceChecklistsViewModel,
  type WorkspaceChecklistsViewModel,
} from '../view-models/use-workspace-checklists-view-model';
import { BackIcon, PlusIcon } from './checklist-icons';
import { ChecklistDetail } from './checklist-detail';
import { ChecklistEditor } from './checklist-editor';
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

function SubScreen({
  label,
  onBack,
  children,
}: Readonly<{ label: string; onBack: () => void; children: ReactNode }>) {
  return (
    <>
      <div className="group-section-head qa-subscreen-head">
        <button type="button" className="qa-back" onClick={onBack}>
          <BackIcon />
          {label}
        </button>
      </div>
      {children}
    </>
  );
}

function ScreenBody({
  vm,
  workspaceId,
  projects,
}: Readonly<{
  vm: WorkspaceChecklistsViewModel;
  workspaceId: string;
  projects: ReadonlyArray<ChecklistShareTarget>;
}>) {
  const { screen, selected } = vm;
  if (screen.kind === 'create') {
    return (
      <SubScreen label="All checklists" onBack={vm.backToList}>
        <ChecklistEditor
          workspaceId={workspaceId}
          checklist={null}
          onSaved={vm.applySaved}
          onCancel={vm.backToList}
          onReload={vm.reload}
        />
      </SubScreen>
    );
  }
  if (!selected) return <LoadingRows rows={3} />;
  if (screen.kind === 'edit') {
    return (
      <SubScreen
        label="Back to checklist"
        onBack={() => vm.openChecklist(selected.id)}
      >
        <ChecklistEditor
          key={`${selected.id}:${String(selected.version)}`}
          workspaceId={workspaceId}
          checklist={selected}
          onSaved={vm.applySaved}
          onCancel={() => vm.openChecklist(selected.id)}
          onReload={vm.reload}
        />
      </SubScreen>
    );
  }
  return (
    <SubScreen label="All checklists" onBack={vm.backToList}>
      <ChecklistDetail
        checklist={selected}
        projects={projects}
        canManage={vm.canManage}
        now={vm.now}
        workspaceId={workspaceId}
        onEdit={() => vm.editChecklist(selected.id)}
        onShared={vm.applyShared}
        onArchived={vm.applyArchived}
      />
    </SubScreen>
  );
}

export function WorkspaceChecklistsSection({
  workspaceId,
  projects,
  initialChecklistId,
}: Readonly<{
  workspaceId: string;
  projects: ReadonlyArray<ChecklistShareTarget>;
  initialChecklistId?: string | null;
}>) {
  const vm = useWorkspaceChecklistsViewModel({
    workspaceId,
    enabled: Boolean(workspaceId),
    initialChecklistId,
  });

  if (vm.screen.kind !== 'list') {
    return (
      <div className="qa-section">
        <ScreenBody vm={vm} workspaceId={workspaceId} projects={projects} />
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
