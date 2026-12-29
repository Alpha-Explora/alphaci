import type { PersonNameEntry } from '@/shared/api/contracts';
import { request } from '@/shared/api/request';

export const peopleNamesRepository = {
  async list(): Promise<Map<string, string>> {
    const people = await request<PersonNameEntry[]>('/directory/names');
    return new Map(
      people.map(({ login, name }) => [login.toLowerCase(), name]),
    );
  },
};
