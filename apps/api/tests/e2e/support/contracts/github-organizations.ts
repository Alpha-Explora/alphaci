import type { GithubOrganizationsResponse } from '@alphaci/api-contracts';
import { z } from 'zod';

const timestamp = z.iso.datetime({ offset: true });

const GithubOrganizationSchema = z.strictObject({
  id: z.uuid(),
  login: z.string(),
  isMain: z.boolean(),
  access: z.enum([
    'ready',
    'selected_repositories',
    'suspended',
    'not_installed',
    'unchecked',
  ]),
  checkedAt: timestamp.nullable(),
  addedAt: timestamp,
});

export const GithubOrganizationsResponseSchema = z.strictObject({
  items: z.array(GithubOrganizationSchema),
  installUrl: z.string().nullable(),
}) satisfies z.ZodType<GithubOrganizationsResponse>;
