export const PLAYWRIGHT_LIVE_MAX_EVENTS_PER_BATCH = 200;

export const PLAYWRIGHT_LIVE_MAX_BODY_BYTES = 256 * 1024;

export const PLAYWRIGHT_LIVE_MAX_TESTS_PER_RUN = 2000;

export const PLAYWRIGHT_LIVE_MAX_TESTS_RETURNED = 500;

export const PLAYWRIGHT_LIVE_RUN_RETENTION = 10;

export const PLAYWRIGHT_LIVE_TEST_STATUSES = [
  'passed',
  'failed',
  'skipped',
  'timedOut',
  'interrupted',
] as const;

export const PLAYWRIGHT_LIVE_RUN_FINISH_STATUSES = [
  'passed',
  'failed',
  'timedout',
  'interrupted',
] as const;

export const PLAYWRIGHT_LIVE_EVENT_TYPES = [
  'run_started',
  'test_started',
  'test_finished',
  'run_finished',
] as const;
