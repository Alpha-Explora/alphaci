import { Injectable } from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';
import type {
  UserSubscriptionLookup,
  UserSubscriptionSummary,
} from '#kernel/ports/user-footprint.port';

@Injectable()
export class UserSubscriptionLookupRepository implements UserSubscriptionLookup {
  constructor(private readonly databaseService: DatabaseService) {}

  async findLatestSubscription(
    userId: string,
  ): Promise<UserSubscriptionSummary | null> {
    const result = await this.databaseService.query<{
      plan: string;
      plan_code: string;
      status: string;
      current_period_end: string | null;
    }>(
      `
        SELECT plan, plan_code, status, current_period_end
          FROM billing.user_subscriptions
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT 1;
      `,
      [userId],
    );
    const row = result.rows[0];
    return row
      ? {
          plan: row.plan,
          planCode: row.plan_code,
          status: row.status,
          currentPeriodEnd: row.current_period_end,
        }
      : null;
  }
}
