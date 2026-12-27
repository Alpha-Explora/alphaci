import { deleteAccount } from '@/features/auth/session/data';

export const settingsRepository = {
  deleteAccount(): Promise<void> {
    return deleteAccount().then(() => undefined);
  },
};
