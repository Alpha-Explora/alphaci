import type {
  ImportableRepositoriesResponse,
  ImportRepositoriesResponse,
} from '@alphaci/api-contracts';
import { z } from 'zod';

type Matches<Schema extends z.ZodType, Contract> =
  z.output<Schema> extends Contract
    ? Contract extends z.output<Schema>
      ? true
      : never
    : never;

export const ImportableRepositoriesSchema = z.strictObject({
  owner: z.string().nullable(),
  truncated: z.boolean(),
  items: z.array(
    z.strictObject({
      repoFullName: z.string(),
      name: z.string(),
      private: z.boolean(),
      language: z.string().nullable(),
      pushedAt: z.string().nullable(),
      empty: z.boolean(),
      tracked: z.boolean(),
    }),
  ),
});

export const ImportRepositoriesSchema = z.strictObject({
  deliveryProjectId: z.uuid().nullable(),
  items: z.array(
    z.strictObject({
      repoFullName: z.string(),
      projectId: z.uuid().nullable(),
      code: z
        .enum([
          'REPOSITORY_ALREADY_ADDED',
          'REPOSITORY_NOT_ACCESSIBLE',
          'REPOSITORY_NOT_ADDED',
        ])
        .nullable(),
      error: z.string().nullable(),
    }),
  ),
});

const typesAgree: [
  Matches<typeof ImportableRepositoriesSchema, ImportableRepositoriesResponse>,
  Matches<typeof ImportRepositoriesSchema, ImportRepositoriesResponse>,
] = [true, true];
void typesAgree;
