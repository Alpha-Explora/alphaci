const FAILED_CONCLUSIONS: ReadonlySet<string> = new Set([
  'failure',
  'timed_out',
  'startup_failure',
]);

export function isFailedConclusion(
  conclusion: string | null | undefined,
): boolean {
  return FAILED_CONCLUSIONS.has(conclusion ?? '');
}
