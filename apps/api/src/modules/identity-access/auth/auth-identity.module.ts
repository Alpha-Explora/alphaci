import { Global, Module } from '@nestjs/common';

import { SESSION_USER_LOOKUP } from '#kernel/auth/session-user-lookup.contract';
import { DatabaseModule } from '#kernel/db/database.module';
import { OAuthStateRepository } from './infrastructure/oauth-state.repository';
import { UsersRepository } from './infrastructure/users.repository';

@Global()
@Module({
  imports: [DatabaseModule],
  providers: [
    UsersRepository,
    OAuthStateRepository,
    {
      provide: SESSION_USER_LOOKUP,
      useExisting: UsersRepository,
    },
  ],
  exports: [UsersRepository, OAuthStateRepository, SESSION_USER_LOOKUP],
})
export class AuthIdentityModule {}
