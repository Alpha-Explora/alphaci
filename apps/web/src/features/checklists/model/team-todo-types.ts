import type { ProjectTodoStatus, TodoPerson } from '@/shared/api/contracts';

import type { BacklogPriority } from './requirement-types';

export type { TodoPerson };
export type TeamTodoStatus = ProjectTodoStatus;

export interface TeamTodo {
  id: string;
  title: string;
  notes: string | null;
  assignee: TodoPerson | null;
  dueDate: string | null;
  priority: BacklogPriority | null;
  status: TeamTodoStatus;
  createdByLogin: string | null;
  completedByLogin: string | null;
  rowVersion: number;
  canEdit: boolean;
}

export interface TeamTodoList {
  todos: TeamTodo[];
  assignees: TodoPerson[];
}

export interface TeamTodoDraft {
  title: string;
  assigneeId: string;
  dueDate: string;
  priority: BacklogPriority | '';
}

export interface CreateTeamTodoInput {
  title: string;
  assigneeId?: string;
  dueDate?: string;
  priority?: BacklogPriority;
}

export interface UpdateTeamTodoInput {
  expectedRowVersion: number;
  status?: TeamTodoStatus;
  assigneeId?: string | null;
}
