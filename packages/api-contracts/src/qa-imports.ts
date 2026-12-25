import type { BacklogPriority } from './project-todos.js';

export interface ImportSheet {
  name: string;
  headers: string[];
  rows: string[][];
}

export interface QaImportPreviewResponse {
  sheets: ImportSheet[];
}

export interface ImportStoryRow {
  feature: string;
  title: string;
  acceptanceCriteria: string | null;
  priority: BacklogPriority | null;
  dueDate: string | null;
}

export interface StoryImportResult {
  added: number;
  skipped: number;
  newFeatures: number;
}
