import type {
  BoardCard,
  ProjectBoard,
} from '@/features/checklists/model/board-rules';

export const MIGUEL = { id: 'user-dev', login: 'miguel-dev' };
export const ANA = { id: 'user-qa', login: 'ana-qa' };

export function boardCard(overrides: Partial<BoardCard> = {}): BoardCard {
  return {
    id: 'story-1',
    requirementId: 'feature-1',
    featureName: 'Checkout',
    title: 'Pay with a saved card',
    acceptanceCriteria: null,
    columnId: 'todo',
    moveStages: ['todo', 'in_progress', 'in_qa'],
    qaResult: null,
    assignee: null,
    dueDate: null,
    priority: null,
    testCaseCount: 0,
    rowVersion: 4,
    ...overrides,
  };
}

export function projectBoard(
  overrides: Partial<ProjectBoard> = {},
): ProjectBoard {
  return {
    iteration: {
      id: 'iteration-1',
      number: 1,
      versionLabel: 'v1',
      status: 'active',
    } as ProjectBoard['iteration'],
    viewerId: MIGUEL.id,
    columns: [
      { id: 'todo', stage: 'todo', name: 'To do', color: 'neutral' },
      {
        id: 'in_progress',
        stage: 'in_progress',
        name: 'In progress',
        color: 'blue',
      },
      { id: 'in_qa', stage: 'in_qa', name: 'In QA', color: 'amber' },
      { id: 'done', stage: 'done', name: 'Done', color: 'green' },
    ],
    cards: [
      boardCard(),
      boardCard({
        id: 'story-2',
        requirementId: 'feature-2',
        featureName: 'Orders',
        title: 'Track an order',
        columnId: 'done',
        moveStages: [],
        qaResult: 'passed',
        assignee: MIGUEL,
      }),
    ],
    features: [
      { id: 'feature-1', name: 'Checkout' },
      { id: 'feature-2', name: 'Orders' },
    ],
    people: [MIGUEL, ANA],
    permissions: { canManage: false, canAssign: true },
    ...overrides,
  };
}
