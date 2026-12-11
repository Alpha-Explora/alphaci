import type { SessionUser, SubscriptionState } from './session-user.interface';

export interface SubscriptionAccessPort {
  getForUser(user: SessionUser): Promise<SubscriptionState>;
}

export const SUBSCRIPTION_ACCESS = Symbol('SubscriptionAccess');
