import type { PlatformAppRole } from './platform-admin.port';

export interface AppRoleLookup {
  findAppRole(userId: string): Promise<PlatformAppRole>;
}

export const APP_ROLE_LOOKUP = Symbol('AppRoleLookup');
