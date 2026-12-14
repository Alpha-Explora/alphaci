import type {
  PlaywrightLiveRunWire,
  PlaywrightLiveTestWire,
} from '@/shared/api/contracts';

export type {
  PlaywrightLiveRunningTest,
  PlaywrightLiveStatus,
} from '@/shared/api/contracts';

export type PlaywrightLiveTestStatus = 'passed' | 'failed' | 'skipped';

export interface PlaywrightLiveTest extends Omit<
  PlaywrightLiveTestWire,
  'status'
> {
  status: PlaywrightLiveTestStatus;
}

export interface PlaywrightLiveRun extends Omit<
  PlaywrightLiveRunWire,
  'tests'
> {
  tests: PlaywrightLiveTest[];
}
