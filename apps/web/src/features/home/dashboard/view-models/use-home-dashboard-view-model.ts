'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useCapabilities } from '@/features/capabilities';
import { useWorkspaceSelection } from '@/features/workspace/selection';

import { homeRepository } from '../../data/home-repository';
import { homeLayoutFor } from '../../model/home-layout-rules';
import { buildPersonaDashboard } from '../../model/home-persona-dashboard';
import type {
  HomeLayout,
  HomeSectionStates,
  PersonaDashboard,
} from '../../model/home-persona-types';
import { computeRunStats, runsForTeam } from '../../model/home-rules';
import type {
  AppRole,
  DeliveryPortfolioNode,
  GroupActivityItem,
  GroupSummary,
  MyAssignedRepository,
  ProjectFoldersSnapshot,
  ProvisionedProject,
  RunGroup,
  RunStats,
  SectionStatus,
  TeamQaOverview,
  WorkflowHistoryItem,
} from '../../model/home-types';

interface Section<T> {
  data: T;
  status: SectionStatus;
  error: string | null;
}

type WorkspaceData = {
  group: GroupSummary | null;
  portfolio: DeliveryPortfolioNode[];
  assignments: MyAssignedRepository[];
  activity: GroupActivityItem[];
};

type SectionKey =
  'history' | 'projects' | 'runs' | 'workspace' | 'folders' | 'qaOverview';

export interface HomeDashboardViewModel {
  layout: HomeLayout;
  history: Section<WorkflowHistoryItem[]>;
  projects: Section<ProvisionedProject[]>;
  runs: Section<RunGroup[]>;
  teamRuns: RunGroup[];
  runStats: RunStats;
  workspace: Section<WorkspaceData>;
  folders: Section<ProjectFoldersSnapshot | null>;
  qaOverview: Section<TeamQaOverview | null>;
  sections: HomeSectionStates;
  persona: PersonaDashboard;
  reload: () => void;
  welcomeDismissed: boolean;
  dismissWelcome: () => void;
}

const EMPTY_WORKSPACE: WorkspaceData = {
  group: null,
  portfolio: [],
  assignments: [],
  activity: [],
};

const ERRORS = {
  history: 'Could not load workflow history.',
  projects: 'Could not load projects.',
  workspace:
    'Some group information could not be loaded. You can still review your projects and runs.',
  folders: "Could not load this team's Projects.",
  qaOverview: 'Could not load QA progress for this team.',
} as const;

function loadingSection<T>(data: T): Section<T> {
  return { data, status: 'loading', error: null };
}

function readySection<T>(data: T): Section<T> {
  return { data, status: 'ready', error: null };
}

function failedSection<T>(empty: T, error: string | null): Section<T> {
  return error === null
    ? readySection(empty)
    : { data: empty, status: 'error', error };
}

const SKIPPED = {
  history: readySection<WorkflowHistoryItem[]>([]),
  workspace: readySection(EMPTY_WORKSPACE),
  folders: readySection<ProjectFoldersSnapshot | null>(null),
  qaOverview: readySection<TeamQaOverview | null>(null),
};

function sectionLoader(
  counters: Record<SectionKey, number>,
  isActive: () => boolean,
) {
  return function load<T>(
    key: SectionKey,
    read: Promise<T>,
    apply: (section: Section<T>) => void,
    empty: T,
    error: string | null,
  ): void {
    counters[key] += 1;
    const id = counters[key];
    const fresh = () => isActive() && id === counters[key];
    read.then(
      (data) => {
        if (fresh()) apply(readySection(data));
      },
      () => {
        if (fresh()) apply(failedSection(empty, error));
      },
    );
  };
}

function sectionState<T>(section: Section<T>) {
  return { status: section.status, error: section.error };
}

export function useHomeDashboardViewModel(options: {
  enabled: boolean;
  appRole?: AppRole | null;
}): HomeDashboardViewModel {
  const { enabled, appRole } = options;
  const { selectedWorkspaceId } = useWorkspaceSelection();
  const capabilities = useCapabilities();
  const layoutSettled = capabilities.status !== 'loading';
  const qaChecklistsEnabled =
    !layoutSettled || capabilities.qaChecklistsEnabled;
  const layout = useMemo(
    () => homeLayoutFor({ appRole, qaChecklistsEnabled }),
    [appRole, qaChecklistsEnabled],
  );
  const { needs } = layout;

  const [history, setHistory] = useState(
    loadingSection<WorkflowHistoryItem[]>([]),
  );
  const [projects, setProjects] = useState(
    loadingSection<ProvisionedProject[]>([]),
  );
  const [runs, setRuns] = useState(loadingSection<RunGroup[]>([]));
  const [workspace, setWorkspace] = useState(loadingSection(EMPTY_WORKSPACE));
  const [folders, setFolders] = useState(
    loadingSection<ProjectFoldersSnapshot | null>(null),
  );
  const [qaOverview, setQaOverview] = useState(
    loadingSection<TeamQaOverview | null>(null),
  );

  const [welcomeDismissed, setWelcomeDismissed] = useState(false);
  const [nonce, setNonce] = useState(0);
  const req = useRef<Record<SectionKey, number>>({
    history: 0,
    projects: 0,
    runs: 0,
    workspace: 0,
    folders: 0,
    qaOverview: 0,
  });

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const load = sectionLoader(req.current, () => active);
    load(
      'projects',
      homeRepository.projects(selectedWorkspaceId),
      setProjects,
      [],
      ERRORS.projects,
    );
    load(
      'runs',
      homeRepository.recentRuns(selectedWorkspaceId),
      setRuns,
      [],
      null,
    );
    return () => {
      active = false;
    };
  }, [enabled, selectedWorkspaceId, nonce]);

  useEffect(() => {
    if (!enabled || !layoutSettled) return;
    let active = true;
    const load = sectionLoader(req.current, () => active);
    const ws = selectedWorkspaceId;
    if (needs.history)
      load(
        'history',
        homeRepository.workflowHistory(),
        setHistory,
        [],
        ERRORS.history,
      );
    if (needs.workspace) {
      load(
        'workspace',
        homeRepository.workspaceOverview(ws),
        setWorkspace,
        EMPTY_WORKSPACE,
        ERRORS.workspace,
      );
    }
    if (needs.folders && ws)
      load(
        'folders',
        homeRepository.projectFolders(ws),
        setFolders,
        null,
        ERRORS.folders,
      );
    if (needs.qaOverview && ws) {
      load(
        'qaOverview',
        homeRepository.teamQaOverview(ws),
        setQaOverview,
        null,
        ERRORS.qaOverview,
      );
    }
    return () => {
      active = false;
    };
  }, [
    enabled,
    layoutSettled,
    selectedWorkspaceId,
    nonce,
    needs.history,
    needs.workspace,
    needs.folders,
    needs.qaOverview,
  ]);

  const hasWorkspace = Boolean(selectedWorkspaceId);
  const historySection = needs.history ? history : SKIPPED.history;
  const workspaceSection = needs.workspace ? workspace : SKIPPED.workspace;
  const foldersSection =
    needs.folders && hasWorkspace ? folders : SKIPPED.folders;
  const qaSection =
    needs.qaOverview && hasWorkspace ? qaOverview : SKIPPED.qaOverview;

  const teamRuns = useMemo(
    () => runsForTeam(runs.data, projects.data, projects.status === 'ready'),
    [runs.data, projects.data, projects.status],
  );
  const runStats = useMemo(() => computeRunStats(teamRuns), [teamRuns]);
  const persona = useMemo(
    () =>
      buildPersonaDashboard({
        layout,
        groupId: selectedWorkspaceId,
        folders: foldersSection.data,
        overview: qaSection.data,
        teamRuns,
        projects: projects.data,
      }),
    [
      layout,
      selectedWorkspaceId,
      foldersSection.data,
      qaSection.data,
      teamRuns,
      projects.data,
    ],
  );
  const sections: HomeSectionStates = {
    projects: sectionState(projects),
    runs: sectionState(runs),
    folders: sectionState(foldersSection),
    qaOverview: sectionState(qaSection),
  };
  const reload = useCallback(() => setNonce((n) => n + 1), []);

  const dismissWelcome = useCallback(() => {
    setWelcomeDismissed(true);
    void homeRepository.completeOnboarding().catch(() => {});
  }, []);

  return {
    layout,
    history: historySection,
    projects,
    runs,
    teamRuns,
    runStats,
    workspace: workspaceSection,
    folders: foldersSection,
    qaOverview: qaSection,
    sections,
    persona,
    reload,
    welcomeDismissed,
    dismissWelcome,
  };
}
