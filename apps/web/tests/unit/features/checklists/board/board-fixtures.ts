import type {
  BoardCard,
  ProjectBoard,
} from '@/features/checklists/model/board-rules';

import type { Requirement } from '@/features/checklists/model/requirement-types';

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
    imageCount: 0,
    commentCount: 0,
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

export function requirementFor(
  id: string,
  name: string,
  itemIds: readonly string[],
): Requirement {
  return {
    id,
    kind: 'functional',
    deliveryProjectId: 'dp-1',
    workspaceId: 'g-1',
    name,
    description: null,
    version: 1,
    archivedAt: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    legacyChecklistId: null,
    items: itemIds.map((itemId, position) => ({
      id: itemId,
      requirementId: id,
      position,
      title: 'Pay with a saved card',
      acceptanceCriteria: null,
      verificationType: 'manual',
      testIdentifier: null,
      progress: 'todo',
      progressBy: null,
      progressAt: null,
      rowVersion: 4,
      canSetProgress: true,
      testCategories: [],
    })),
    progressCounts: { todo: itemIds.length, in_progress: 0, done: 0 },
  };
}
