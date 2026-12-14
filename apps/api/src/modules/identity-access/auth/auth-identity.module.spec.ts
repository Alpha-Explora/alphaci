import { Test } from '@nestjs/testing';

import {
  SESSION_USER_LOOKUP,
  type SessionUserLookup,
} from '#kernel/auth/session-user-lookup.contract';
import { DatabaseService } from '#kernel/db/database.service';
import { AuthIdentityModule } from './auth-identity.module';

describe('AuthIdentityModule', () => {
  it('resolves SESSION_USER_LOOKUP to a provider that implements findSessionUser', async () => {
    const query = jest.fn().mockResolvedValue({
      rows: [
        {
          id: 'user-1',
          login: 'dev-one',
          display_name: null,
          email: null,
          avatar_url: null,
          onboarding_completed_at: null,
          is_internal: false,
        },
      ],
    });
    const module = await Test.createTestingModule({
      imports: [AuthIdentityModule],
    })
      .overrideProvider(DatabaseService)
      .useValue({ query })
      .compile();

    const lookup = module.get<SessionUserLookup>(SESSION_USER_LOOKUP);

    expect(typeof lookup.findSessionUser).toBe('function');
    await expect(lookup.findSessionUser('user-1')).resolves.toEqual(
      expect.objectContaining({ id: 'user-1', login: 'dev-one' }),
    );
    expect(query).toHaveBeenCalledWith(expect.any(String), ['user-1']);
  });
});
