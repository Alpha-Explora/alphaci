'use client';

import './project-page-header.css';

import { useState, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

import {
  qaScopeFromFolder,
  withProjectOnPage,
  type QaScope,
} from '@/features/checklists';
import { IterationStatus } from '@/features/checklists/iteration';

import { PageTitle } from '@/shared/layout/page-strip';
import { projectStatusVariant } from '../../model/projects-rules';
import type { ProvisionedProject } from '@/features/projects';
import type { AppRole } from '@/shared/api/contracts';
import type { SpecialAccess } from '@/shared/api/special-access';
import { cloneValue } from '../model/clone-rules';
import {
  isAboutOneRepository,
  isStudioTab,
  seesProjectAsProduct,
  type ProjectDetailTab,
} from '../model/project-detail-tab-rules';
import type { ProjectFolderViewModel } from '../view-models/use-project-folder-view-model';
import { useProjectDetailTabsViewModel } from '../view-models/use-project-detail-tabs-view-model';
import type { ProjectDetailTabsViewModel } from '../view-models/use-project-detail-tabs-view-model';
import { CloneCard } from './clone-card';
import { ProjectRepoPicker } from './project-repo-picker';
import { projectDetailTabGroups } from './project-detail-tab-config';
import { ProjectDetailTopTabs } from './project-detail-top-tabs';
import { BoardTabPanel } from './board-tab-panel';
import { OverviewTab } from './overview-tab';
import { PipelineTab } from './pipeline-tab';
import { HostingTab } from './hosting-tab';
import { AuditTab } from './audit-tab';
import { SettingsTab } from './settings-tab';
import { CodeTabPanel } from './code-tab-panel';
import { CommitsTabPanel } from './commits-tab-panel';
import { PullsTabPanel } from './pulls-tab-panel';
import { ChecklistsTabPanel } from './checklists-tab-panel';
import { HistoryTabPanel } from './history-tab-panel';
import { QaStudioTabPanel } from './qa-studio-tab-panel';
import { PoStudioTabPanel } from './po-studio-tab-panel';

const PROJECTS_PATH = [{ label: 'Projects', href: '/workflows' }];

export { WorkflowStageList } from './workflow-stage-list';

interface ProjectDetailTabsProps {
  project: ProvisionedProject;
  external?: boolean;
  dangerZone?: ReactNode;
  appRole?: AppRole;
  specialAccess?: readonly SpecialAccess[];
  viewerLogin?: string;
  folder?: ProjectFolderViewModel;
}

interface ProjectDetailTabPanelProps {
  project: ProvisionedProject;
  vm: ProjectDetailTabsViewModel;
  dangerZone?: ReactNode;
  qaScope: QaScope;
  studioToolbarSlot: HTMLElement | null;
}

const TAB_PANELS: Record<
  ProjectDetailTab,
  (props: ProjectDetailTabPanelProps) => ReactNode
> = {
  overview: OverviewTab,
  board: BoardTabPanel,
  code: CodeTabPanel,
  commits: CommitsTabPanel,
  pulls: PullsTabPanel,
  checklists: ChecklistsTabPanel,
  pipeline: PipelineTab,
  hosting: HostingTab,
  qa: QaStudioTabPanel,
  po: PoStudioTabPanel,
  audit: AuditTab,
  history: HistoryTabPanel,
  settings: SettingsTab,
};

function canAccessFolderQa(folder: ProjectDetailTabsProps['folder']): boolean {
  return folder?.status !== 'loading' && folder?.project?.canAccessQa !== false;
}

export function ProjectDetailTabs({
  project,
  external = false,
  dangerZone,
  appRole,
  specialAccess,
  viewerLogin,
  folder,
}: Readonly<ProjectDetailTabsProps>) {
  const vm = useProjectDetailTabsViewModel({
    projectId: project.id,
    repoFullName: project.repoFullName,
    workflowFilesFallback: project.workflowFiles,
    appRole,
    specialAccess,
    viewerLogin,
    canAccessQa: canAccessFolderQa(folder),
  });
  const TabPanel = TAB_PANELS[vm.tab];
  const productView = seesProjectAsProduct(appRole);
  const folderScope = qaScopeFromFolder(
    folder?.status ?? 'idle',
    folder?.project ?? null,
  );
  const qaScope = withProjectOnPage(folderScope);
  const tabs = (
    <ProjectDetailTopTabs
      groups={projectDetailTabGroups(vm.visibleTabs)}
      value={vm.tab}
      onChange={vm.setTab}
      label="Project sections"
      idPrefix="project-detail"
    />
  );
  const [studioSlot, setStudioSlot] = useState<HTMLDivElement | null>(null);
  const studioControls = studioControlsSlot(vm.tab, setStudioSlot);
  const headerTabs = productView ? (
    <TitleRowTabs controls={studioControls} tabs={tabs} />
  ) : undefined;
  const clone = overviewClone(vm.tab, project);
  const iteration = iterationStatusFor(folder, vm);

  return (
    <section
      className="project-detail-panel project-detail-panel--page"
      aria-label="Project detail"
    >
      <RepoPickerFor folder={folder} productView={productView} vm={vm} />
      <ProjectPageHeader
        project={project}
        external={external}
        folder={folder}
        vm={vm}
        tabs={headerTabs}
        clone={clone}
        iteration={iteration}
      />
      <div
        className="project-sections"
        data-tour={productView ? undefined : 'project-detail-tabs'}
      >
        {productView ? null : (
          <>
            {tabs}
            {studioControls}
          </>
        )}
        <div className="project-sections__body">
          <OverviewLoadBanner status={vm.status} />
          <OverviewErrorBanner message={vm.error} />
          <motion.div
            key={vm.tab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
          >
            <TabPanel
              project={project}
              vm={vm}
              dangerZone={dangerZone}
              qaScope={qaScope}
              studioToolbarSlot={studioSlot}
            />
          </motion.div>
        </div>
      </div>
    </section>
  );
}

function studioControlsSlot(
  tab: ProjectDetailTab,
  ref: (element: HTMLDivElement | null) => void,
): ReactNode {
  if (!isStudioTab(tab)) return null;
  return <div className="project-studio-controls" ref={ref} />;
}

function TitleRowTabs({
  controls,
  tabs,
}: Readonly<{ controls: ReactNode; tabs: ReactNode }>) {
  return (
    <div className="project-tabs-bar">
      {controls}
      <div className="project-tabs-bar__tabs" data-tour="project-detail-tabs">
        {tabs}
      </div>
    </div>
  );
}

function RepoPickerFor({
  folder,
  productView,
  vm,
}: Readonly<{
  folder: ProjectFolderViewModel | undefined;
  productView: boolean;
  vm: ProjectDetailTabsViewModel;
}>) {
  if (!folder?.projectName || folder.options.length < 2) return null;
  if (productView || !isAboutOneRepository(vm.tab)) return null;
  return (
    <ProjectRepoPicker
      options={folder.options}
      projectName={folder.projectName}
      currentTab={vm.tab}
      visibleTabs={vm.visibleTabs}
    />
  );
}

function iterationStatusFor(
  folder: ProjectFolderViewModel | undefined,
  vm: ProjectDetailTabsViewModel,
): ReactNode {
  const deliveryProjectId = folder?.project?.deliveryProjectId ?? null;
  if (!deliveryProjectId || !vm.qaChecklistsEnabled) return undefined;
  return <IterationStatus deliveryProjectId={deliveryProjectId} enabled />;
}

function overviewClone(
  tab: ProjectDetailTab,
  project: ProvisionedProject,
): ReactNode {
  if (
    tab !== 'overview' ||
    !cloneValue('https', project.repoFullName, project.repoUrl)
  ) {
    return undefined;
  }
  return (
    <CloneCard repoFullName={project.repoFullName} repoUrl={project.repoUrl} />
  );
}

function ProjectPageHeader({
  project,
  external,
  folder,
  vm,
  tabs,
  clone,
  iteration,
}: Readonly<{
  project: ProvisionedProject;
  external: boolean;
  folder: ProjectFolderViewModel | undefined;
  vm: ProjectDetailTabsViewModel;
  tabs: ReactNode;
  clone: ReactNode;
  iteration: ReactNode;
}>) {
  const identityShown = vm.tab === 'overview';
  if (!folder?.projectName) {
    return (
      <ProjectDetailHeader
        project={project}
        external={external}
        tabs={tabs}
        clone={clone}
        identityShown={identityShown}
        iteration={iteration}
      />
    );
  }
  return (
    <ProjectFolderHeader
      project={project}
      external={external}
      projectName={folder.projectName}
      tabs={tabs}
      clone={clone}
      identityShown={identityShown}
      iteration={iteration}
    />
  );
}

function headerClassName(
  base: string,
  tabs: ReactNode,
  identityShown: boolean,
): string {
  return [
    base,
    tabs ? 'project-detail-header--tabs' : '',
    identityShown
      ? 'project-detail-header--summary'
      : 'project-detail-header--bare',
  ]
    .filter(Boolean)
    .join(' ');
}

function HiddenTitle({ title }: Readonly<{ title: string }>) {
  return (
    <PageTitle className="project-detail-header__sr-title" path={PROJECTS_PATH}>
      {title}
    </PageTitle>
  );
}

function HeaderClone({ clone }: Readonly<{ clone: ReactNode }>) {
  if (!clone) return null;
  return <div className="project-detail-header__clone">{clone}</div>;
}

function ProjectDetailHeader({
  project,
  external,
  tabs,
  clone,
  identityShown,
  iteration,
}: Readonly<{
  project: ProvisionedProject;
  external: boolean;
  tabs?: ReactNode;
  clone?: ReactNode;
  identityShown: boolean;
  iteration?: ReactNode;
}>) {
  const title = project.repoFullName;
  if (!identityShown && !tabs) return <HiddenTitle title={title} />;
  return (
    <div
      className={headerClassName('project-detail-header', tabs, identityShown)}
    >
      {tabs ? <div className="project-detail-header__aside">{tabs}</div> : null}
      {identityShown ? (
        <div className="project-detail-header__identity">
          <PageTitle className="workflow-page-title" path={PROJECTS_PATH}>
            {title}
          </PageTitle>
          <p className="project-folder-header__repo">
            <span>{project.serviceName}</span>
            <ProjectStatusBadges project={project} external={external} />
            {iteration}
          </p>
        </div>
      ) : (
        <HiddenTitle title={title} />
      )}
      <HeaderClone clone={clone} />
    </div>
  );
}

function ProjectStatusBadges({
  project,
  external,
}: Readonly<{ project: ProvisionedProject; external: boolean }>) {
  return (
    <span className="project-detail-header-badges">
      <span
        className={`project-status-badge ${projectStatusVariant(project.status)}`}
      >
        {project.status}
      </span>
      {external ? (
        <span className="project-status-badge external">External</span>
      ) : null}
    </span>
  );
}

function ProjectFolderHeader({
  project,
  external,
  projectName,
  tabs,
  clone,
  identityShown,
  iteration,
}: Readonly<{
  project: ProvisionedProject;
  external: boolean;
  projectName: string;
  tabs?: ReactNode;
  clone?: ReactNode;
  identityShown: boolean;
  iteration?: ReactNode;
}>) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      className={headerClassName(
        'project-detail-header project-folder-header',
        tabs,
        identityShown,
      )}
      initial={reduceMotion ? false : { opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
    >
      {tabs ? <div className="project-folder-header__aside">{tabs}</div> : null}
      {identityShown ? (
        <div className="project-folder-header__identity">
          <PageTitle className="workflow-page-title" path={PROJECTS_PATH}>
            {projectName}
          </PageTitle>
          <p className="project-folder-header__repo">
            <span className="project-folder-header__repo-name">
              {project.repoFullName}
            </span>
            <ProjectStatusBadges project={project} external={external} />
            {iteration}
          </p>
        </div>
      ) : (
        <HiddenTitle title={projectName} />
      )}
      <HeaderClone clone={clone} />
    </motion.div>
  );
}

function OverviewLoadBanner({
  status,
}: Readonly<{ status: ProjectDetailTabsViewModel['status'] }>) {
  if (status !== 'loading') return null;
  return <p className="env-empty-state">Loading project overview...</p>;
}

function OverviewErrorBanner({
  message,
}: Readonly<{ message: string | null }>) {
  if (!message) return null;
  return (
    <p className="error-text" style={{ margin: 0 }}>
      {message}
    </p>
  );
}
