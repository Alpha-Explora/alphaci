import type { StageId } from '@alphaci/api-contracts';

export type { StageId };

export const STAGE_ORDER = [
  'access',
  'quality',
  'package',
  'verify',
] as const satisfies readonly StageId[];

type UnlistedStage = Exclude<StageId, (typeof STAGE_ORDER)[number]>;

export const STAGE_ORDER_IS_COMPLETE: [UnlistedStage] extends [never]
  ? true
  : never = true;
