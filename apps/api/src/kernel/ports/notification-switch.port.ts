import type { NotificationSwitch } from '@alphaci/api-contracts';

export type { NotificationSwitch };

export interface NotificationSwitchPort {
  read(): Promise<NotificationSwitch>;
  set(
    enabled: boolean,
    actor: { id: string; login: string | null },
  ): Promise<NotificationSwitch>;
}

export const NOTIFICATION_SWITCH = Symbol('NOTIFICATION_SWITCH');
