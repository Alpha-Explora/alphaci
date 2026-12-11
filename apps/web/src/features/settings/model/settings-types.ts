export type { WorkspacesMeResponse } from '@/shared/api/contracts';

export type SettingsSection =
  'account' | 'team' | 'appearance' | 'connections' | 'guide' | 'danger';

export const SECTION_LABELS: Record<SettingsSection, string> = {
  account: 'Account',
  team: 'Team',
  appearance: 'Appearance',
  connections: 'Connections',
  guide: 'Guide',
  danger: 'Danger Zone',
};
