'use client';

import './qa-studio.css';

import { useId, type ReactNode, type Ref } from 'react';
import { createPortal } from 'react-dom';

import type { AppRole } from '@/shared/api/contracts';

import { SemanticCoverageCard } from '../../semantic-coverage';
import { lockedIterationNumber } from '../../model/iteration-rules';
import {
  playwrightTabStatus,
  projectPlaywrightResults,
  type PlaywrightResults,
  type StudioColumnTab,
} from '../../model/playwright-tab-rules';
import { UNFILED_REASON } from '../../model/qa-promotion-rules';
import {
  studioContent,
  type StudioContent,
} from '../../model/qa-mobile-app-rules';
import { passedLabel } from '../../model/qa-run-rules';
import type { ProjectQaRun } from '../../model/project-run-types';
import {
  REPOSITORY_SCOPE,
  type QaScope,
  type RepositoryRoles,
} from '../../model/qa-scope';
import {
  scopePlaywrightResults,
  showsRepositories,
  studioColumnRules,
  type StudioColumnRules,
} from '../../model/studio-role-rules';
import {
  automationSignal,
  launcherLabel,
  NO_QA_ENVIRONMENT,
} from '../../model/qa-studio-rules';
import {
  PreviewCaptureContext,
  type PreviewCaptureTarget,
} from '../view-models/preview-capture-target';
import { ShowRepositoriesContext } from '../view-models/repository-visibility';
import { useFloatingChecklistFocus } from '../view-models/use-floating-checklist-focus';
import {
  useMobileAppsViewModel,
  type MobileAppsViewModel,
} from '../view-models/use-mobile-apps-view-model';
import {
  useRailWidth,
  type RailWidthViewModel,
} from '../view-models/use-rail-width';
import { useStudioCaptureTarget } from '../view-models/use-studio-capture-target';
import { useStudioFitHeight } from '../view-models/use-studio-fit-height';
import type { PoDeliveryViewModel } from '../view-models/use-po-delivery-view-model';
import type { ProjectRunViewModel } from '../view-models/use-project-run-view-model';
import type { QaPromotionViewModel } from '../view-models/use-qa-promotion-view-model';
import {
  useStudioColumnTab,
  type StudioColumnTabViewModel,
} from '../view-models/use-studio-column-tab';
import {
  useStudioRunsViewModel,
  type StudioRunsViewModel,
} from '../view-models/use-studio-runs-view-model';
import {
  useStudioViewportViewModel,
  type StudioViewportViewModel,
} from '../view-models/use-studio-viewport-view-model';
import {
  ColumnBar,
  ColumnTabPanel,
  ColumnTabs,
  type ColumnTabBadges,
} from './column-tabs';
import { MobileAppsPane, StudioContentSwitch } from './mobile-apps-pane';
import {
  PlaywrightPanel,
  type PlaywrightSource,
  type PlaywrightViewer,
  type RenderRepositoryChecks,
} from './playwright-panel';
import { PoAcceptancePanel } from './po-acceptance-panel';
import { MergeAllDialog, MergeAllOutcome } from './po-delivery';
import { PreviewPane } from './preview-pane';
import { ProjectRunPanel } from './project-run-panel';
import {
  PromotionBarFoot,
  PromotionStatusChip,
  StudioMergeAction,
} from './promotion-bar';
import { RailResizeHandle } from './rail-resize-handle';
import { RunSummary } from './run-signoff';
import { ChecklistIcon, FlaskIcon, RailPinIcon } from './studio-icons';
import { StudioToolbar, type StudioToolbarPlacement } from './studio-toolbar';

function StudioNotice({
  title,
  text,
  tone,
  onRetry,
}: Readonly<{
  title: string;
  text: string;
  tone?: 'danger';
  onRetry?: () => void;
}>) {
  return (
    <div
      className={`qa-panel-state${tone ? ` qa-panel-state--${tone}` : ''}`}
      role={tone ? 'alert' : undefined}
    >
      <h3 className="qa-panel-state__title">{title}</h3>
      <p className="qa-panel-state__text">{text}</p>
      {onRetry ? (
        <button type="button" className="ghost-button" onClick={onRetry}>
          Try again
        </button>
      ) : null}
    </div>
  );
}

export type StudioKind = 'qa' | 'po';

const DRAWER_TITLES: Record<StudioKind, string> = {
  qa: 'QA checklist',
  po: 'Acceptance',
};

function ColumnHeading({
  label,
  title,
  progress,
}: Readonly<{ label: ReactNode; title: ReactNode; progress: ReactNode }>) {
  return (
    <div className="qa-run-card__head">
      <div className="qa-run-card__picker">
        {label}
        {title}
      </div>
      {progress}
    </div>
  );
}

function projectProgressRun(run: ProjectRunViewModel): DrawerRun | null {
  if (run.status !== 'ready' || !run.run) return null;
  return lockedIterationNumber(run.run.iteration) === null ? run.run : null;
}

function RunSkeletonCard() {
  return <div className="hier-skeleton qa-skeleton-card" aria-hidden="true" />;
}

function PreviewColumn({
  vm,
  frameRef,
  mobile,
}: Readonly<{
  vm: StudioViewportViewModel;
  frameRef: PreviewCaptureTarget;
  mobile: MobileAppsViewModel;
}>) {
  if (vm.status === 'loading' || waitsForMobileApps(vm, mobile))
    return (
      <div className="hier-skeleton qa-skeleton-stage" aria-hidden="true" />
    );
  if (vm.status === 'error') {
    return (
      <StudioNotice
        title="Environments did not load"
        text={vm.error ?? ''}
        tone="danger"
        onRetry={vm.retry}
      />
    );
  }
  if (vm.environments.length === 0) {
    if (mobile.status === 'error') {
      return (
        <StudioNotice
          title="Mobile builds did not load"
          text="GitHub could not be read. Try again in a moment."
          tone="danger"
          onRetry={mobile.retry}
        />
      );
    }
    return (
      <StudioNotice
        title={
          vm.providerError
            ? 'Deployments could not be read'
            : NO_QA_ENVIRONMENT.title
        }
        text={vm.providerError ?? NO_QA_ENVIRONMENT.text}
      />
    );
  }
  return <PreviewPane vm={vm} frameRef={frameRef} />;
}

function waitsForMobileApps(
  vm: StudioViewportViewModel,
  mobile: MobileAppsViewModel,
): boolean {
  return vm.environments.length === 0 && mobile.status === 'loading';
}

function ContentColumn({
  content,
  viewport,
  mobile,
  frameRef,
  projectId,
  studio,
}: Readonly<{
  content: StudioContent;
  viewport: StudioViewportViewModel;
  mobile: MobileAppsViewModel;
  frameRef: PreviewCaptureTarget;
  projectId: string;
  studio: StudioKind;
}>) {
  if (content === 'apps')
    return <MobileAppsPane vm={mobile} projectId={projectId} studio={studio} />;
  return <PreviewColumn vm={viewport} frameRef={frameRef} mobile={mobile} />;
}

type DrawerRun = Pick<ProjectQaRun, 'summary' | 'automation'>;

function PanelHeader({
  title,
  headingId,
  bar,
  playwright,
}: Readonly<{
  title: string;
  headingId: string;
  bar: ReactNode;
  playwright: boolean;
}>) {
  return (
    <div className="qa-drawer__head">
      <div className="qa-drawer__heading">
        {playwright ? <FlaskIcon /> : <ChecklistIcon />}
        <h2 className="qa-drawer__title" id={headingId}>
          {title}
        </h2>
      </div>
      {bar}
    </div>
  );
}

function compactProgress(run: DrawerRun): string {
  return `${String(run.summary.byStatus.passed ?? 0)}/${String(run.summary.total)}`;
}

function RailStrip({
  vm,
  run,
  title,
  panelId,
  tabs,
  hasTabs,
}: Readonly<{
  vm: StudioViewportViewModel;
  run: DrawerRun | null;
  title: string;
  panelId: string;
  tabs: ReactNode;
  hasTabs: boolean;
}>) {
  return (
    <div className="qa-rail__strip">
      <button
        type="button"
        className="qa-rail__pin"
        aria-label={`Keep ${title} open`}
        aria-pressed={vm.isRailPinned}
        aria-controls={panelId}
        title={vm.isRailPinned ? `Collapse ${title}` : `Keep ${title} open`}
        onClick={vm.toggleRailPinned}
      >
        <RailPinIcon pinned={vm.isRailPinned} />
      </button>
      <span className="qa-rail__divider" aria-hidden="true" />
      {hasTabs ? tabs : <RailSummary run={run} title={title} />}
    </div>
  );
}

function RailSummary({
  run,
  title,
}: Readonly<{ run: DrawerRun | null; title: string }>) {
  const signal = automationSignal(run);
  const summary = launcherLabel(run, title);
  return (
    <div className="qa-rail__summary" title={summary}>
      <ChecklistIcon />
      {run ? (
        <span className="qa-rail__count" aria-hidden="true">
          {compactProgress(run)}
        </span>
      ) : null}
      <span
        className="qa-rail__dot"
        data-tone={signal.tone}
        aria-hidden="true"
      />
      <span className="sr-only">{`${summary}. ${signal.label}`}</span>
    </div>
  );
}

type CommitChip = { commitSha: string | null; commitSource: null } | null;

function projectSnapshot(
  run: ProjectRunViewModel,
  projectId: string,
): { commit: CommitChip; current: DrawerRun | null } {
  if (run.status !== 'ready') return { commit: null, current: null };
  const head = run.heads.find((entry) => entry.projectId === projectId) ?? null;
  return {
    commit: head ? { commitSha: head.currentSha, commitSource: null } : null,
    current: run.run,
  };
}

type DockScroll = 'items' | 'column';

function RunRail({
  vm,
  run,
  title,
  panelTitle,
  scroll,
  panelId,
  headingId,
  tabs,
  hasTabs,
  bar,
  playwright,
  resize,
  children,
}: Readonly<{
  vm: StudioViewportViewModel;
  run: DrawerRun | null;
  title: string;
  panelTitle: string;
  scroll: DockScroll;
  panelId: string;
  headingId: string;
  tabs: ReactNode;
  hasTabs: boolean;
  bar: ReactNode;
  playwright: boolean;
  resize: RailWidthViewModel;
  children: ReactNode;
}>) {
  return (
    <div
      className="qa-rail"
      data-pinned={String(vm.isRailPinned)}
      data-hover-suppressed={String(vm.railHoverSuppressed)}
      onPointerLeave={vm.releaseRailHover}
    >
      <RailStrip
        vm={vm}
        run={run}
        title={title}
        panelId={panelId}
        tabs={tabs}
        hasTabs={hasTabs}
      />
      <div
        className="qa-studio__run"
        data-scroll={scroll}
        id={panelId}
        role="region"
        aria-labelledby={headingId}
      >
        <RailResizeHandle vm={resize} label={title} />
        <PanelHeader
          title={panelTitle}
          headingId={headingId}
          bar={bar}
          playwright={playwright}
        />
        {children}
      </div>
    </div>
  );
}

function NoProjectNotice() {
  return <StudioNotice title="No Project to verify" text={UNFILED_REASON} />;
}

function StudioColumn({
  studio,
  qaScope,
  projectMode,
  projectRun,
  appRole,
  promotion,
  delivery,
  approvalHold,
}: Readonly<{
  studio: StudioKind;
  qaScope: QaScope;
  projectMode: boolean;
  projectRun: ProjectRunViewModel;
  appRole: AppRole | null | undefined;
  promotion: QaPromotionViewModel;
  delivery: PoDeliveryViewModel;
  approvalHold: string | null;
}>) {
  if (qaScope.kind === 'pending') return <RunSkeletonCard />;
  if (studio === 'po' && projectMode) {
    return (
      <PoAcceptancePanel
        qaScope={qaScope}
        projectRun={projectRun}
        promotion={promotion}
        delivery={delivery}
        appRole={appRole}
      />
    );
  }
  if (projectMode && qaScope.kind === 'project') {
    const progressRun = projectProgressRun(projectRun);
    return (
      <div className="qa-run-card">
        <ColumnHeading
          label={<span className="qa-toolbar__label">QA testing</span>}
          title={<h3 className="qa-run-card__title">{qaScope.projectName}</h3>}
          progress={
            progressRun ? (
              <RunSummary run={progressRun} variant="inline" />
            ) : null
          }
        />
        <ProjectRunPanel
          deliveryProjectId={qaScope.deliveryProjectId}
          vm={projectRun}
          appRole={appRole}
          summaryShown={false}
          approvalHold={approvalHold}
        />
        {projectRun.run ? (
          <SemanticCoverageCard deliveryProjectId={qaScope.deliveryProjectId} />
        ) : null}
      </div>
    );
  }
  return <NoProjectNotice />;
}

function toolbarPlacement(
  isFullScreen: boolean,
  slot: HTMLElement | null | undefined,
): StudioToolbarPlacement | 'pending' {
  if (isFullScreen || slot === undefined) return 'studio';
  return slot ? 'tab-row' : 'pending';
}

function StudioControls({
  vm,
  content,
  commit,
  fullScreenRef,
  slot,
}: Readonly<{
  vm: StudioViewportViewModel;
  content: StudioContent;
  commit: CommitChip;
  fullScreenRef: Ref<HTMLButtonElement>;
  slot: HTMLElement | null | undefined;
}>) {
  if (vm.environments.length === 0 || content === 'apps') return null;
  const placement = toolbarPlacement(vm.isFullScreen, slot);
  if (placement === 'pending') return null;
  const toolbar = (
    <StudioToolbar
      vm={vm}
      commit={commit}
      fullScreenRef={fullScreenRef}
      placement={placement}
    />
  );
  return placement === 'tab-row' && slot
    ? createPortal(toolbar, slot)
    : toolbar;
}

function playwrightSource(
  runs: StudioRunsViewModel,
  qaScope: QaScope,
): PlaywrightSource | null {
  if (!runs.projectMode || qaScope.kind !== 'project') return null;
  return { deliveryProjectId: qaScope.deliveryProjectId, vm: runs.projectRun };
}

function playwrightResults(
  source: PlaywrightSource | null,
): PlaywrightResults | null {
  if (!source || source.vm.status !== 'ready' || !source.vm.run) return null;
  return projectPlaywrightResults(source.vm.run);
}

function PlaywrightColumn({
  pending,
  source,
  results,
  appRole,
  projectId,
  opened,
  viewer,
  renderRepositoryChecks,
}: Readonly<{
  pending: boolean;
  source: PlaywrightSource | null;
  results: PlaywrightResults | null;
  appRole: AppRole | null | undefined;
  projectId: string;
  opened: boolean;
  viewer: PlaywrightViewer;
  renderRepositoryChecks?: RenderRepositoryChecks;
}>) {
  if (pending) return <RunSkeletonCard />;
  if (!source) return <NoProjectNotice />;
  return (
    <PlaywrightPanel
      source={source}
      results={results}
      appRole={appRole}
      projectId={projectId}
      opened={opened}
      viewer={viewer}
      renderRepositoryChecks={renderRepositoryChecks}
    />
  );
}

function repositoryRoles(qaScope: QaScope): RepositoryRoles {
  return qaScope.kind === 'project' ? (qaScope.repositoryRoles ?? {}) : {};
}

function ColumnPanels({
  rules,
  tabsId,
  tab,
  checklist,
  playwright,
}: Readonly<{
  rules: StudioColumnRules;
  tabsId: string;
  tab: 'checklist' | 'playwright';
  checklist: ReactNode;
  playwright: ReactNode;
}>) {
  if (!rules.tabs) {
    return (
      <div className="qa-colpanel" data-tab="checklist">
        {checklist}
      </div>
    );
  }
  return (
    <>
      <ColumnTabPanel
        baseId={tabsId}
        tab="checklist"
        selected={tab === 'checklist'}
      >
        {checklist}
      </ColumnTabPanel>
      <ColumnTabPanel
        baseId={tabsId}
        tab="playwright"
        selected={tab === 'playwright'}
      >
        {playwright}
      </ColumnTabPanel>
    </>
  );
}

function RailTabs({
  viewport,
  columnTab,
  tabsId,
  run,
  results,
  title,
  label,
}: Readonly<{
  viewport: StudioViewportViewModel;
  columnTab: StudioColumnTabViewModel;
  tabsId: string;
  run: DrawerRun | null;
  results: PlaywrightResults | null;
  title: string;
  label: string;
}>) {
  const badges: ColumnTabBadges = {
    checklist: {
      text: run ? compactProgress(run) : null,
      spoken: run ? passedLabel(run) : null,
      title: launcherLabel(run, title),
    },
    playwright: {
      status: playwrightTabStatus(results),
      signal: automationSignal(run),
    },
  };
  return (
    <ColumnTabs
      vm={columnTab}
      baseId={tabsId}
      badges={badges}
      label={label}
      onChoose={viewport.releaseRailHover}
    />
  );
}

function showsPlaywright(
  rules: StudioColumnRules,
  tab: StudioColumnTab,
): boolean {
  return rules.tabs && tab === 'playwright';
}

function panelTitleFor(
  rules: StudioColumnRules,
  tab: StudioColumnTab,
  studio: StudioKind,
): string {
  return showsPlaywright(rules, tab) ? 'Playwright' : DRAWER_TITLES[studio];
}

function ColumnFoot({
  promotion,
  delivery,
  qaScope,
  repositoryName,
}: Readonly<{
  promotion: QaPromotionViewModel;
  delivery: PoDeliveryViewModel;
  qaScope: QaScope;
  repositoryName: string;
}>) {
  return (
    <>
      <PromotionBarFoot vm={promotion} projectName={repositoryName}>
        <MergeAllOutcome vm={delivery} />
      </PromotionBarFoot>
      <MergeAllDialog
        vm={delivery}
        projectName={
          qaScope.kind === 'project' ? qaScope.projectName : repositoryName
        }
      />
    </>
  );
}

function previewFramed(vm: StudioViewportViewModel): 'true' | 'false' {
  return vm.status === 'loading' || vm.canFrame ? 'true' : 'false';
}

function testedRunId(run: ProjectRunViewModel): string | null {
  return projectProgressRun(run) && run.run ? run.run.id : null;
}

function useStudioContent(options: {
  qaScope: QaScope;
  projectRun: ProjectRunViewModel;
  projectId: string;
  viewport: StudioViewportViewModel;
  enabled: boolean;
}) {
  const { qaScope, projectRun, projectId, viewport, enabled } = options;
  const mobile = useMobileAppsViewModel({
    deliveryProjectId:
      qaScope.kind === 'project' ? qaScope.deliveryProjectId : null,
    runId: testedRunId(projectRun),
    projectId,
    enabled:
      enabled &&
      projectRun.status !== 'idle' &&
      projectRun.status !== 'loading',
  });
  const hasPage = viewport.environments.length > 0;
  const hasApps = mobile.apps.length > 0;
  const content = studioContent({
    hasPage: hasPage || viewport.status === 'loading',
    hasApps,
    chosen: mobile.chosen,
  });
  return {
    mobile,
    content,
    choice: hasPage && hasApps,
    rail: content === 'apps' ? { ...viewport, isRailPinned: true } : viewport,
  };
}

export function QaStudioPanel({
  projectId,
  appRole,
  projectName,
  qaScope = REPOSITORY_SCOPE,
  studio = 'qa',
  toolbarSlot,
  renderRepositoryChecks,
  mobileBuildsEnabled = false,
}: Readonly<{
  projectId: string;
  appRole: AppRole | null | undefined;
  projectName?: string;
  qaScope?: QaScope;
  studio?: StudioKind;
  toolbarSlot?: HTMLElement | null;
  renderRepositoryChecks?: RenderRepositoryChecks;
  mobileBuildsEnabled?: boolean;
}>) {
  const viewport = useStudioViewportViewModel({
    projectId,
    enabled: Boolean(projectId),
    studio,
  });
  const railWidth = useRailWidth(studio);
  const runs = useStudioRunsViewModel({ projectId, appRole, qaScope });
  const { projectMode, projectRun, promotion, delivery } = runs;
  const { mobile, content, choice, rail } = useStudioContent({
    qaScope,
    projectRun,
    projectId,
    viewport,
    enabled: mobileBuildsEnabled,
  });
  const focus = useFloatingChecklistFocus({
    isFullScreen: viewport.isFullScreen,
  });
  const panelId = useId();
  const headingId = useId();
  const snapshot = projectMode
    ? projectSnapshot(projectRun, projectId)
    : { commit: null, current: null };
  const columnTab = useStudioColumnTab(studio);
  const tabsId = useId();
  const rules = studioColumnRules(appRole);
  const roles = repositoryRoles(qaScope);
  const capture = useStudioCaptureTarget();
  const { attach: attachPanes, style: panesStyle } =
    useStudioFitHeight<HTMLDivElement>();
  const source = playwrightSource(runs, qaScope);
  const results = scopePlaywrightResults(
    playwrightResults(source),
    rules,
    roles,
  );

  return (
    <ShowRepositoriesContext.Provider value={showsRepositories(appRole)}>
      <div
        role="tabpanel"
        id={`project-detail-panel-${studio}`}
        aria-labelledby={`project-detail-tab-${studio}`}
        className="qa-studio"
        data-studio={studio}
        data-content={content}
        data-full-screen={String(viewport.isFullScreen)}
        data-rail={rail.isRailPinned ? 'pinned' : 'collapsed'}
        data-capturing={String(capture.capturing)}
        data-resizing={String(railWidth.resizing)}
        style={railWidth.style}
      >
        <StudioControls
          vm={viewport}
          content={content}
          commit={snapshot.commit}
          fullScreenRef={focus.toggleRef}
          slot={toolbarSlot}
        />
        {choice ? (
          <StudioContentSwitch content={content} onChoose={mobile.choose} />
        ) : null}
        <div className="qa-studio__panes" ref={attachPanes} style={panesStyle}>
          <div
            className="qa-studio__preview"
            data-framed={content === 'apps' ? 'false' : previewFramed(viewport)}
          >
            <ContentColumn
              content={content}
              viewport={viewport}
              mobile={mobile}
              frameRef={capture.target}
              projectId={projectId}
              studio={studio}
            />
          </div>
          <RunRail
            vm={rail}
            run={snapshot.current}
            title={DRAWER_TITLES[studio]}
            panelTitle={panelTitleFor(rules, columnTab.tab, studio)}
            playwright={showsPlaywright(rules, columnTab.tab)}
            scroll={projectMode ? 'column' : 'items'}
            panelId={panelId}
            headingId={headingId}
            resize={railWidth}
            tabs={
              <RailTabs
                viewport={viewport}
                columnTab={columnTab}
                tabsId={tabsId}
                run={snapshot.current}
                results={results}
                title={DRAWER_TITLES[studio]}
                label={`${DRAWER_TITLES[studio]} and Playwright`}
              />
            }
            hasTabs={rules.tabs}
            bar={
              <ColumnBar
                status={<PromotionStatusChip vm={promotion} />}
                action={
                  <StudioMergeAction
                    promotion={promotion}
                    delivery={delivery}
                  />
                }
              />
            }
          >
            <ColumnFoot
              promotion={promotion}
              delivery={delivery}
              qaScope={qaScope}
              repositoryName={projectName ?? projectId}
            />
            <ColumnPanels
              rules={rules}
              tabsId={tabsId}
              tab={columnTab.tab}
              checklist={
                <PreviewCaptureContext.Provider value={capture.target}>
                  <StudioColumn
                    studio={studio}
                    qaScope={qaScope}
                    projectMode={projectMode}
                    projectRun={projectRun}
                    appRole={appRole}
                    promotion={promotion}
                    delivery={delivery}
                    approvalHold={mobile.approvalHold}
                  />
                </PreviewCaptureContext.Provider>
              }
              playwright={
                <PlaywrightColumn
                  pending={qaScope.kind === 'pending'}
                  source={source}
                  results={results}
                  appRole={appRole}
                  projectId={projectId}
                  opened={columnTab.playwrightOpened}
                  viewer={{
                    rules,
                    roles,
                    active: columnTab.tab === 'playwright',
                  }}
                  renderRepositoryChecks={renderRepositoryChecks}
                />
              }
            />
          </RunRail>
        </div>
      </div>
    </ShowRepositoriesContext.Provider>
  );
}
