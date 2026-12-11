import { test } from '@playwright/test';

import { JOURNEYS, runJourney } from './qa-journeys';

for (const journey of JOURNEYS) {
  test(`qa:${journey.id} ${journey.title}`, async ({
    page,
    context,
    baseURL,
  }) => {
    await runJourney({ page, context, baseURL: baseURL! }, journey);
  });
}
