import { isDateOnly, type BacklogPriority } from './backlog-schedule.rules';

export interface StoryImportRow {
  feature: string;
  title: string;
  acceptanceCriteria?: string | null;
  priority?: BacklogPriority | null;
  dueDate?: string | null;
}

export interface ImportedStory {
  title: string;
  acceptanceCriteria: string | null;
  priority: BacklogPriority | null;
  dueDate: string | null;
}

export interface ImportedFeature {
  name: string;
  stories: ImportedStory[];
}

export type StoryRowProblem = 'blank' | 'date' | 'duplicate';

const key = (value: string): string => value.toLowerCase();

function rowProblem(
  row: StoryImportRow,
  feature: ImportedFeature | undefined,
): StoryRowProblem | null {
  if (!row.feature.trim() || !row.title.trim()) return 'blank';
  if (row.dueDate && !isDateOnly(row.dueDate)) return 'date';
  const title = key(row.title.trim());
  return feature?.stories.some((story) => key(story.title) === title)
    ? 'duplicate'
    : null;
}

export function groupStories(
  rows: readonly StoryImportRow[],
):
  | { features: ImportedFeature[] }
  | { problem: StoryRowProblem; index: number } {
  const features = new Map<string, ImportedFeature>();
  for (const [index, row] of rows.entries()) {
    const name = row.feature.trim();
    const known = features.get(key(name));
    const problem = rowProblem(row, known);
    if (problem) return { problem, index };
    const feature = known ?? { name, stories: [] };
    feature.stories.push({
      title: row.title.trim(),
      acceptanceCriteria: row.acceptanceCriteria?.trim() || null,
      priority: row.priority ?? null,
      dueDate: row.dueDate ?? null,
    });
    features.set(key(name), feature);
  }
  return { features: [...features.values()] };
}
