'use client';

import { TeamPageShell, type TeamPageHeading } from '@/features/teams/shell';

import { legacyTeamsRedirect } from '../../model/teams-rules';
import { TeamMembersPanel } from './team-members-panel';

const HEADING: TeamPageHeading = {
  title: (team) => (team ? `Members · ${team.name}` : 'Teams'),
};

export function TeamsDetailView() {
  return (
    <TeamPageShell
      loadingLabel="Loading team"
      path="/teams"
      heading={HEADING}
      redirect={legacyTeamsRedirect}
    >
      {({ team, vm }) => (
        <TeamMembersPanel
          key={team.id}
          team={team}
          onMembershipChanged={vm.refreshTeam}
        />
      )}
    </TeamPageShell>
  );
}
