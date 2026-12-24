'use client';

import Link from 'next/link';
import { useState, type SyntheticEvent } from 'react';

import type { AuthSession } from '@/features/auth/session';
import { CreateGroupDialog } from '@/features/groups/create';
import { BrandMark } from '@/shared/layout/brand-mark';

import {
  railTeams,
  teamColorIndex,
  teamInitials,
  type RailTeam,
} from '../model/team-rail';
import { canCreateWorkspace } from '../model/workspace-types';
import { useWorkspaceCreated } from '../view-models/use-workspace-created';
import { AccountMenu } from './account-menu';
import { PlusIcon } from './nav-icons';
import { useWorkspaceSelection } from './workspace-selection-context';

interface Tip {
  text: string;
  top: number;
}

function tipHandlers(text: string, setTip: (tip: Tip | null) => void) {
  const show = (event: SyntheticEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    setTip({ text, top: box.top + box.height / 2 });
  };
  const hide = () => setTip(null);
  return {
    onPointerEnter: show,
    onPointerLeave: hide,
    onFocus: show,
    onBlur: hide,
  };
}

export function RailBrand({
  onNavigate,
}: Readonly<{ onNavigate: () => void }>) {
  return (
    <Link
      href="/home"
      className="team-rail-brand"
      aria-label="AlphaCI home"
      onClick={onNavigate}
    >
      <BrandMark variant="icon" height={26} decorative />
    </Link>
  );
}

export function TeamRail({
  teams,
  session,
  onLogout,
  isLoggingOut,
  onSwitch,
  onWorkspaceCreated,
}: Readonly<{
  teams: readonly RailTeam[];
  session: AuthSession | null;
  onLogout: () => void;
  isLoggingOut: boolean;
  onSwitch: (workspaceId: string) => void;
  onWorkspaceCreated: () => void;
}>) {
  const { selectedWorkspace, setSelectedWorkspaceId } = useWorkspaceSelection();
  const [createOpen, setCreateOpen] = useState(false);
  const [tip, setTip] = useState<Tip | null>(null);
  const onCreated = useWorkspaceCreated(onWorkspaceCreated);
  const canCreate = canCreateWorkspace(session?.appRole);
  const currentId = selectedWorkspace?.id ?? null;

  function select(teamId: string) {
    if (teamId === currentId) return;
    setSelectedWorkspaceId(teamId);
    onSwitch(teamId);
  }

  return (
    <>
      <nav
        className="team-rail-teams"
        aria-label="Teams"
        onScroll={() => setTip(null)}
      >
        {railTeams(teams).map((team) => (
          <button
            key={team.id}
            type="button"
            className={`team-square team-square--${teamColorIndex(team.id)}`}
            aria-label={`Switch to ${team.name}`}
            aria-current={team.id === currentId ? 'true' : undefined}
            onClick={() => select(team.id)}
            {...tipHandlers(team.name, setTip)}
          >
            {teamInitials(team.name)}
          </button>
        ))}
        {canCreate ? (
          <button
            type="button"
            className="team-rail-add"
            aria-label="Add a team"
            onClick={() => setCreateOpen(true)}
            {...tipHandlers('Add a team', setTip)}
          >
            <PlusIcon />
          </button>
        ) : null}
      </nav>
      {tip ? (
        <span
          className="team-rail-tip"
          style={{ top: tip.top }}
          aria-hidden="true"
        >
          {tip.text}
        </span>
      ) : null}
      <AccountMenu
        session={session}
        onLogout={onLogout}
        isLoggingOut={isLoggingOut}
      />
      {canCreate ? (
        <CreateGroupDialog
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          onCreated={onCreated}
        />
      ) : null}
    </>
  );
}
