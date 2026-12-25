import type {
  QaImportPreviewResponse,
  StoryImportResult,
} from '@/shared/api/contracts';
import { request } from '@/shared/api/request';
import { storyImportMessage, storyRows } from '../model/qa-import-rules';
import type {
  ImportRow,
  ImportSheet,
  ImportStory,
} from '../model/qa-import-types';
export const qaImportRepository = {
  async preview(projectId: string, file: File): Promise<ImportSheet[]> {
    const body = new FormData();
    body.append('file', file);
    return (
      await request<QaImportPreviewResponse>(
        `/delivery-projects/${encodeURIComponent(projectId)}/qa-import-preview`,
        {
          method: 'POST',
          body,
        },
      )
    ).sheets;
  },
  async requirements(projectId: string, rows: ImportRow[]): Promise<string> {
    return storyImportMessage(
      await request<StoryImportResult>(
        `/delivery-projects/${encodeURIComponent(projectId)}/requirements/import`,
        { method: 'POST', body: JSON.stringify({ rows: storyRows(rows) }) },
      ),
    );
  },
  async testCases(story: ImportStory, rows: ImportRow[]): Promise<string> {
    const result = await request<{ added: number; skipped: number }>(
      `/requirements/${encodeURIComponent(story.requirementId)}/items/${encodeURIComponent(story.itemId)}/test-cases/import`,
      {
        method: 'POST',
        body: JSON.stringify({
          rows: rows.map((row) => ({
            category: row.group,
            title: row.title,
            expectedResult: row.details,
          })),
        }),
      },
    );
    return `${result.added} test cases imported; ${result.skipped} identical cases skipped.`;
  },
};
