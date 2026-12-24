import type { BacklogPriority, TodoPerson } from './project-todos.js';
import type { ProjectIterationRef } from './qa-iterations.js';

export type BoardStage = 'todo' | 'in_progress' | 'in_qa' | 'done';

export type BoardColor =
  'neutral' | 'blue' | 'amber' | 'green' | 'red' | 'violet' | 'teal' | 'rust';

export type BoardQaResult = 'failed' | 'passed' | 'accepted';

export interface BoardColumn {
  id: string;
  stage: BoardStage;
  name: string;
  color: BoardColor;
}

export interface BoardCard {
  id: string;
  requirementId: string;
  featureName: string;
  title: string;
  acceptanceCriteria: string | null;
  columnId: string;
  moveStages: BoardStage[];
  qaResult: BoardQaResult | null;
  assignee: TodoPerson | null;
  dueDate: string | null;
  priority: BacklogPriority | null;
  testCaseCount: number;
  rowVersion: number;
}

export interface BoardFeature {
  id: string;
  name: string;
}

export interface ProjectBoard {
  iteration: ProjectIterationRef;
  viewerId: string;
  columns: BoardColumn[];
  cards: BoardCard[];
  features: BoardFeature[];
  people: TodoPerson[];
  permissions: { canManage: boolean; canAssign: boolean };
}

export interface UpdateBoardCardRequest {
  columnId?: string;
  expectedRowVersion?: number;
  assigneeId?: string | null;
}

export interface SaveBoardColumnsRequest {
  columns: Array<Omit<BoardColumn, 'id'> & { id?: string }>;
  moves?: Array<{ fromColumnId: string; toColumnId: string }>;
}
