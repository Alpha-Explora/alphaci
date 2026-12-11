/*
 * The session user and plan are wire types in @alphaci/api-contracts
 * (GET /auth/me sends them), which the web app imports too. The API calls the
 * plan `SubscriptionState`.
 */
export type {
  SessionUser,
  SubscriptionInfo as SubscriptionState,
  SubscriptionPlan,
  SubscriptionStatus,
} from '@alphaci/api-contracts';
