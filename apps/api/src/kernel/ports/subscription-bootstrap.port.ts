import type { SubscriptionState } from '#kernel/auth/session-user.interface';

export interface SubscriptionBootstrapPort {
  ensureDefaultFreeSubscription(userId: string): Promise<SubscriptionState>;
}

export const SUBSCRIPTION_BOOTSTRAP = Symbol('SUBSCRIPTION_BOOTSTRAP');
