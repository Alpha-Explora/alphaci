'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

import {
  capabilityAvailability,
  useCapabilities,
} from '@/features/capabilities/current';
import { useHostAvailability } from '@/features/hosts/availability';
import { useNotificationsSummaryViewModel } from '@/features/notifications/summary';

import {
  canOpenTeamActivity,
  sidebarMainItems,
  type SidebarMainItem,
  type WorkspaceAppRole,
} from '../model/workspace-types';
import { pageWorkspaceToSelect } from '../model/workspace-switcher-rules';
import { useWorkspaceSelection } from '../views/workspace-selection-context';
import { useWorkspaceSelectionViewModel } from './use-workspace-selection-view-model';

export interface AppNavViewModel {
  pathname: string;
  status: ReturnType<typeof useWorkspaceSelectionViewModel>['status'];
  error: string | null;
  notifications: ReturnType<typeof useNotificationsSummaryViewModel>;
  workspaces: ReturnType<typeof useWorkspaceSelectionViewModel>;
  mainItems: SidebarMainItem[];
}

function useSelectPageWorkspace(pageWorkspaceId: string | null | undefined) {
  const { workspaces, otherWorkspaces, setSelectedWorkspaceId } =
    useWorkspaceSelection();
  const appliedFor = useRef<string | null>(null);

  useEffect(() => {
    const next = pageWorkspaceToSelect({
      pageWorkspaceId,
      appliedFor: appliedFor.current,
      members: workspaces,
      others: otherWorkspaces,
    });
    if (!next) return;
    appliedFor.current = next;
    setSelectedWorkspaceId(next);
  }, [otherWorkspaces, pageWorkspaceId, setSelectedWorkspaceId, workspaces]);
}

export function useAppNavViewModel(options: {
  guest: boolean;
  userId?: string | null;
  isPlatformAdmin?: boolean;
  appRole?: WorkspaceAppRole | null;
  platformRole?: string | null;
  pageWorkspaceId?: string | null;
}): AppNavViewModel {
  const pathname = usePathname();
  const capabilities = useCapabilities();
  const workspaces = useWorkspaceSelectionViewModel({
    enabled: !options.guest,
    capability: capabilityAvailability(
      capabilities.status,
      capabilities.workspacesEnabled,
    ),
    includeOtherTeams: Boolean(options.isPlatformAdmin),
  });
  useSelectPageWorkspace(options.pageWorkspaceId);
  const notifications = useNotificationsSummaryViewModel({
    guest: options.guest,
    userId: options.userId,
    capability: capabilityAvailability(
      capabilities.status,
      capabilities.notificationsEnabled,
    ),
  });
  const { refreshWorkspaces } = useWorkspaceSelection();
  useEffect(() => {
    if (notifications.workspaceRevision > 0) refreshWorkspaces();
  }, [notifications.workspaceRevision, refreshWorkspaces]);
  useEffect(() => {
    const refresh = () => {
      if (!options.guest && document.visibilityState !== 'hidden')
        refreshWorkspaces();
    };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [options.guest, refreshWorkspaces]);
  const { qaChecklistsEnabled, managedHostDeliveryEnabled } = capabilities;
  const hostAvailability = useHostAvailability(
    !options.guest && managedHostDeliveryEnabled,
  );
  const { selectedWorkspace } = useWorkspaceSelection();
  const canOpenActivity = canOpenTeamActivity({
    guest: options.guest,
    appRole: options.appRole,
    platformRole: options.platformRole,
    teamRole: selectedWorkspace?.role ?? null,
  });

  return {
    pathname,
    status: workspaces.status,
    error: workspaces.error,
    workspaces,
    notifications,
    mainItems: sidebarMainItems({
      guest: options.guest,
      qaChecklistsEnabled,
      canOpenActivity,
      hostsEnabled: hostAvailability === 'enabled',
    }),
  };
}
