import { Module } from '@nestjs/common';

import { SubscriptionModule } from './subscription/subscription.module';
import { UsageModule } from './usage/usage.module';

@Module({
  imports: [SubscriptionModule, UsageModule],
  exports: [SubscriptionModule, UsageModule],
})
export class BillingModule {}
