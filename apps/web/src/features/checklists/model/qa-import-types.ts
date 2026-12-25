export type { ImportSheet } from '@/shared/api/contracts';
export type ImportMode = 'requirements' | 'test-cases';
export interface ImportMapping {
  group: number;
  title: number;
  details: number;
  priority?: number;
  dueDate?: number;
}
export interface ImportRow {
  row: number;
  group: string;
  title: string;
  details: string;
  priority?: string;
  dueDate?: string;
}
export interface ImportStory {
  requirementId: string;
  itemId: string;
  label: string;
}
