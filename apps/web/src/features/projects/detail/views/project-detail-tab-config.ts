import { type SideTabGroup } from '@/features/groups/workspace';

import type { ProjectDetailTab } from '../model/project-detail-tab-rules';

export const PROJECT_DETAIL_TAB_GROUPS: ReadonlyArray<
  SideTabGroup<ProjectDetailTab>
> = [
  {
    heading: 'Work',
    items: [
      { id: 'overview', label: 'Overview' },
      { id: 'board', label: 'Board' },
      { id: 'code', label: 'Code' },
      { id: 'commits', label: 'Commits' },
      { id: 'pulls', label: 'Pull requests' },
      { id: 'checklists', label: 'Checklists' },
    ],
  },
  {
    heading: 'Pipeline',
    items: [{ id: 'pipeline', label: 'Pipeline' }],
  },
  {
    heading: 'Delivery',
    items: [
      { id: 'hosting', label: 'Hosting' },
      { id: 'qa', label: 'QA Studio' },
      { id: 'po', label: 'PO Studio' },
    ],
  },
  {
    heading: 'Records',
    items: [
      { id: 'audit', label: 'Audit' },
      { id: 'history', label: 'Release' },
    ],
  },
  {
    heading: 'Configuration',
    items: [{ id: 'settings', label: 'Settings' }],
  },
];

export function projectDetailTabGroups(
  visible: ReadonlyArray<ProjectDetailTab>,
): Array<SideTabGroup<ProjectDetailTab>> {
  return PROJECT_DETAIL_TAB_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => visible.includes(item.id)),
  })).filter((group) => group.items.length > 0);
}
