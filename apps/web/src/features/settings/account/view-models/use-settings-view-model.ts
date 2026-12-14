'use client';

import { useEffect, useState } from 'react';

import { useWorkspaceSelection } from '@/features/workspace/selection';

import { settingsRepository } from '../../data/settings-repository';
import {
  canSeeTeamSettingsTab,
  settingsNavSections,
  visibleSettingsSection,
} from '../../model/settings-rules';
import type {
  SettingsSection,
  WorkspacesMeResponse,
} from '../../model/settings-types';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export interface SettingsViewModel {
  activeSection: SettingsSection;
  setActiveSection: (section: SettingsSection) => void;
  sections: SettingsSection[];
  teamName: string | null;
  workspaces: WorkspacesMeResponse | null;
  status: 'idle' | 'loading' | 'ready' | 'error';
  workspacesError: string | null;
  isDeleting: boolean;
  deleteMessage: string | null;
  clearDeleteMessage: () => void;
  showDeleteConfirm: boolean;
  setShowDeleteConfirm: (show: boolean) => void;
  deleteConfirmInput: string;
  setDeleteConfirmInput: (value: string) => void;
  deleteAccount: () => Promise<boolean>;
}

export function useSettingsViewModel(options: {
  workspacesEnabled: boolean;
  initialSection?: SettingsSection;
  appRole?: string | null;
}): SettingsViewModel {
  const { workspacesEnabled, initialSection = 'account', appRole } = options;
  const { selectedWorkspace } = useWorkspaceSelection();
  const canManageTeam = canSeeTeamSettingsTab(selectedWorkspace?.role, appRole);

  const [selectedSection, setActiveSection] =
    useState<SettingsSection>(initialSection);
  const activeSection = visibleSettingsSection(selectedSection, canManageTeam);
  const [workspaces, setWorkspaces] = useState<WorkspacesMeResponse | null>(
    null,
  );
  const [workspacesError, setWorkspacesError] = useState<string | null>(null);
  const [status, setStatus] = useState<SettingsViewModel['status']>('idle');
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteMessage, setDeleteMessage] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState('');

  const requests = useLatestRequestSequence();

  useEffect(() => {
    if (activeSection !== 'account' || !workspacesEnabled) return;

    const lease = requests.begin();

    settingsRepository
      .workspaces()
      .then((response) => {
        if (!lease.isCurrent()) return;
        setWorkspaces(response);
        setWorkspacesError(null);
        setStatus('ready');
      })
      .catch(() => {
        if (!lease.isCurrent()) return;
        setWorkspacesError('Workspaces are unavailable right now.');
        setStatus('error');
      });

    return () => lease.cancel();
  }, [activeSection, workspacesEnabled, requests]);

  async function deleteAccount(): Promise<boolean> {
    setIsDeleting(true);
    setDeleteMessage(null);
    try {
      await settingsRepository.deleteAccount();
      return true;
    } catch {
      setDeleteMessage('Failed to delete account. Please try again.');
      setIsDeleting(false);
      return false;
    }
  }

  return {
    activeSection,
    setActiveSection: (section) => {
      if (section === 'account' && workspacesEnabled) setStatus('loading');
      setActiveSection(section);
    },
    sections: settingsNavSections(canManageTeam),
    teamName: selectedWorkspace?.name ?? null,
    workspaces,
    status,
    workspacesError,
    isDeleting,
    deleteMessage,
    clearDeleteMessage: () => setDeleteMessage(null),
    showDeleteConfirm,
    setShowDeleteConfirm,
    deleteConfirmInput,
    setDeleteConfirmInput,
    deleteAccount,
  };
}
