export type BacklogPriority = 'low' | 'medium' | 'high' | 'urgent';

export type ProjectTodoStatus = 'open' | 'done';

export interface TodoPerson {
  id: string;
  login: string | null;
  name?: string | null;
}

export interface ProjectTodo {
  id: string;
  deliveryProjectId: string;
  title: string;
  notes: string | null;
  assignee: TodoPerson | null;
  dueDate: string | null;
  priority: BacklogPriority | null;
  status: ProjectTodoStatus;
  createdBy: TodoPerson;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  completedByLogin: string | null;
  rowVersion: number;
  canEdit: boolean;
}

export interface ProjectTodoList {
  todos: ProjectTodo[];
  assignees: TodoPerson[];
}
