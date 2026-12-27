'use client';

import { useState } from 'react';

import { useWorkspaceSelection } from '@/features/workspace/selection';

import { settingsRepository } from '../../data/settings-repository';
import {
  canSeeTeamSettingsTab,
  settingsNavSections,
  visibleSettingsSection,
} from '../../model/settings-rules';
import type { SettingsSection } from '../../model/settings-types';

export interface SettingsViewModel {
  activeSection: SettingsSection;
  setActiveSection: (section: SettingsSection) => void;
  sections: SettingsSection[];
  teamName: string | null;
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
  initialSection?: SettingsSection;
  appRole?: string | null;
}): SettingsViewModel {
  const { initialSection = 'account', appRole } = options;
  const { selectedWorkspace } = useWorkspaceSelection();
  const canManageTeam = canSeeTeamSettingsTab(selectedWorkspace?.role, appRole);

  const [selectedSection, setActiveSection] =
    useState<SettingsSection>(initialSection);
  const activeSection = visibleSettingsSection(selectedSection, canManageTeam);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteMessage, setDeleteMessage] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState('');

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
    setActiveSection,
    sections: settingsNavSections(canManageTeam),
    teamName: selectedWorkspace?.name ?? null,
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
