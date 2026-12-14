import type { QaPromotionChecklist } from './qa-promotion.contracts';

export interface QaPromotionRunSummary {
  runId: string;
  repositories: ReadonlyArray<{
    repoFullName: string;
    runSha: string | null;
  }>;
}

export function buildQaPromotionPullRequestBody(
  checklists: QaPromotionChecklist[],
  headSha: string,
  run?: QaPromotionRunSummary,
): string {
  const sha7 = headSha.slice(0, 7);
  const lines = checklists.map(
    (checklist) =>
      `- **${checklist.name}** — run ${checklist.runId ?? 'unknown'}, ${
        checklist.verdict ?? 'unknown'
      } (${sha7})`,
  );

  const lead = [
    `Promoting \`uat\` (${sha7}) to \`main\`.`,
    '',
    'QA requirements approved by the Project run:',
    ...lines,
  ];
  if (!run) {
    return lead.join('\n');
  }
  return [
    ...lead,
    '',
    `Project run ${run.runId} covered:`,
    ...run.repositories.map(
      (repository) =>
        `- \`${repository.repoFullName}\` @ ${repository.runSha ? repository.runSha.slice(0, 7) : 'unknown'}`,
    ),
  ].join('\n');
}
