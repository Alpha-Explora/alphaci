import { homePersonaFor } from './home-persona-rules';
import type {
  HomeBlockId,
  HomeBlockState,
  HomeDataNeeds,
  HomeLayout,
  HomeSectionKey,
  HomeSectionStates,
} from './home-persona-types';
import type { AppRole } from './home-types';

const ROLE_HOME_NEEDS: HomeDataNeeds = {
  history: false,
  workspace: false,
  folders: true,
  qaOverview: true,
};
const NO_QA = { qaOverview: false } as const;

type LayoutKey =
  | 'team'
  | 'developer'
  | 'developer-no-qa'
  | 'qa'
  | 'product-owner'
  | 'product-owner-no-qa';

const LAYOUTS: Readonly<Record<LayoutKey, HomeLayout>> = {
  team: {
    persona: 'team',
    qa: false,
    metrics: [],
    main: [],
    side: [],
    needs: {
      history: true,
      workspace: true,
      folders: false,
      qaOverview: false,
    },
  },
  developer: {
    persona: 'developer',
    qa: true,
    metrics: ['returned', 'in-progress', 'failing-runs', 'success-rate'],
    main: ['returned-by-qa', 'board', 'scoped-runs'],
    side: ['my-work'],
    needs: ROLE_HOME_NEEDS,
  },
  'developer-no-qa': {
    persona: 'developer',
    qa: false,
    metrics: ['repositories', 'running', 'failing-runs', 'success-rate'],
    main: ['scoped-runs', 'branch-health'],
    side: ['my-work'],
    needs: { ...ROLE_HOME_NEEDS, ...NO_QA },
  },
  qa: {
    persona: 'qa',
    qa: true,
    metrics: [
      'in-verification',
      'pending-items',
      'failed-or-blocked',
      'ready-for-retest',
      'uat-pass-rate',
    ],
    main: ['projects-in-verification', 'board', 'uat-automation'],
    side: ['ready-for-retest', 'defects'],
    needs: ROLE_HOME_NEEDS,
  },
  'product-owner': {
    persona: 'product-owner',
    qa: true,
    metrics: [
      'need-attention',
      'awaiting-promotion',
      'failing-branches',
      'success-rate',
    ],
    main: ['next-steps', 'project-status'],
    side: ['latest-runs'],
    needs: { ...ROLE_HOME_NEEDS, history: true },
  },
  'product-owner-no-qa': {
    persona: 'product-owner',
    qa: false,
    metrics: ['need-attention', 'running', 'failing-branches', 'success-rate'],
    main: ['next-steps', 'project-status'],
    side: ['latest-runs'],
    needs: { ...ROLE_HOME_NEEDS, history: true, ...NO_QA },
  },
};

function layoutKey(
  persona: ReturnType<typeof homePersonaFor>,
  qaChecklistsEnabled: boolean,
): LayoutKey {
  if (persona === 'team' || persona === 'qa' || qaChecklistsEnabled)
    return persona;
  return `${persona}-no-qa`;
}

export function homeLayoutFor(input: {
  appRole: AppRole | null | undefined;
  qaChecklistsEnabled: boolean;
}): HomeLayout {
  return LAYOUTS[layoutKey(homePersonaFor(input), input.qaChecklistsEnabled)];
}

const BLOCK_SOURCES: Readonly<Record<HomeBlockId, readonly HomeSectionKey[]>> =
  {
    'returned-by-qa': ['qaOverview', 'folders'],
    'scoped-runs': ['runs', 'qaOverview', 'folders'],
    'my-work': ['folders', 'qaOverview', 'runs'],
    'projects-in-verification': ['qaOverview', 'folders'],
    'uat-automation': ['runs', 'folders'],
    'ready-for-retest': ['qaOverview', 'folders'],
    defects: ['qaOverview', 'folders'],
    'branch-health': ['runs', 'folders'],
    board: ['folders', 'qaOverview'],
    'next-steps': ['folders', 'qaOverview', 'runs', 'projects'],
    'project-status': ['folders', 'qaOverview', 'runs'],
    'latest-runs': ['runs'],
  };

export function homeBlockState(
  block: HomeBlockId,
  states: HomeSectionStates,
): HomeBlockState {
  const sources = BLOCK_SOURCES[block];
  return {
    loading: sources.some((key) => states[key].status === 'loading'),
    error: states[sources[0]].error,
  };
}

export function homeMetricsLoading(states: HomeSectionStates): boolean {
  return Object.values(states).some((state) => state.status === 'loading');
}
