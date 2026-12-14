import { Injectable } from '@nestjs/common';

import { MemberDirectorySource } from '../application/member-directory.source';
import type {
  DirectoryDescription,
  DirectoryRead,
} from '../domain/directory.types';
import { DirectoryAccountsRepository } from './directory-accounts.repository';

@Injectable()
export class AccountsDirectorySource extends MemberDirectorySource {
  constructor(private readonly accounts: DirectoryAccountsRepository) {
    super();
  }

  describe(): DirectoryDescription {
    return { source: 'accounts', organization: null };
  }

  async read(): Promise<DirectoryRead> {
    return { kind: 'ok', people: await this.accounts.listActivePeople() };
  }
}
