import { Module } from '@nestjs/common';

import { BillingLookupsModule } from './billing-lookups.module';
import { SubscriptionModule } from './subscription/subscription.module';
import { UsageModule } from './usage/usage.module';

@Module({
  imports: [BillingLookupsModule, SubscriptionModule, UsageModule],
  exports: [SubscriptionModule, UsageModule],
})
export class BillingModule {}
