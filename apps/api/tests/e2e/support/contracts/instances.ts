import type { InstancesResponse } from '@alphaci/api-contracts';
import { z } from 'zod';

const timestamp = z.iso.datetime({ offset: true });

const InstanceSchema = z.strictObject({
  id: z.uuid(),
  name: z.string(),
  url: z.string(),
  state: z.enum(['unchecked', 'working', 'problem', 'not_answering']),
  checkedAt: timestamp.nullable(),
  answeredAt: timestamp.nullable(),
  runningSince: timestamp.nullable(),
  version: z.string().nullable(),
  upPercent: z.number().nullable(),
  outages: z.array(
    z.strictObject({
      state: z.enum(['problem', 'not_answering']),
      startedAt: timestamp,
      endedAt: timestamp.nullable(),
    }),
  ),
  addedAt: timestamp,
});

export const InstancesResponseSchema = z.strictObject({
  items: z.array(InstanceSchema),
}) satisfies z.ZodType<InstancesResponse>;
