import { Global, Module } from '@nestjs/common';

import { DatabaseModule } from '#kernel/db/database.module';
import { USER_SUBSCRIPTION_LOOKUP } from '#kernel/ports/user-footprint.port';
import { UserSubscriptionLookupRepository } from './subscription/infrastructure/user-subscription-lookup.repository';

@Global()
@Module({
  imports: [DatabaseModule],
  providers: [
    UserSubscriptionLookupRepository,
    {
      provide: USER_SUBSCRIPTION_LOOKUP,
      useExisting: UserSubscriptionLookupRepository,
    },
  ],
  exports: [USER_SUBSCRIPTION_LOOKUP],
})
export class BillingLookupsModule {}
