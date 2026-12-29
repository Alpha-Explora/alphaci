import type { AppRole } from '@/shared/api/contracts';

export interface GuideStep {
  title: string;
  detail: string;
  place?: string;
  href?: string;
}

export interface GuideTopic {
  id: string;
  title: string;
  points: readonly string[];
}

export const GUIDE_ROLES: ReadonlyArray<{ role: AppRole; label: string }> = [
  { role: 'lead', label: 'Product owner' },
  { role: 'member', label: 'Developer' },
  { role: 'qa', label: 'QA' },
  { role: 'admin', label: 'Admin' },
];

export const GUIDE_STEPS: Readonly<Record<AppRole, readonly GuideStep[]>> = {
  lead: [
    {
      title: 'Create a Project',
      detail: 'Name it. Developers add the repositories.',
      place: 'Open Projects',
      href: '/workflows',
    },
    {
      title: 'Add Developers and QA',
      detail: 'Choose who works on this Project.',
      place: 'Project, Manage',
    },
    {
      title: 'Write Features and stories',
      detail: 'Say what the Project must do, or import a file.',
      place: 'Project, Board',
    },
    {
      title: 'Check what QA approved',
      detail: 'Pass each story, or send it back.',
      place: 'Project, PO Studio',
    },
    {
      title: 'Merge to main',
      detail: 'This puts the work in production.',
      place: 'Project, PO Studio',
    },
  ],
  member: [
    {
      title: 'Add a repository',
      detail: 'Create a new one, or import one you already have.',
      place: 'Open Projects',
      href: '/workflows',
    },
    {
      title: 'Pick a story',
      detail: 'Move it to In progress.',
      place: 'Project, Board',
    },
    {
      title: 'Open a pull request into dev',
      detail:
        'The checks run by themselves. A dev lead approves it, if there is one.',
      place: 'Project, Pull requests',
    },
    {
      title: 'Send dev to uat',
      detail: 'QA tests your work there.',
      place: 'Project, Pull requests',
    },
    {
      title: 'Move the story to In QA',
      detail: 'If QA finds a problem, it comes back to you.',
      place: 'Project, Board',
    },
  ],
  qa: [
    {
      title: 'Find what is ready',
      detail: 'Look for stories marked In QA.',
      place: 'Project, Board',
    },
    {
      title: 'Start QA testing',
      detail: 'It covers every story on the current uat version.',
      place: 'Project, QA Studio',
    },
    {
      title: 'Test each story',
      detail: 'Mark it Passed or Failed. A failed story goes back.',
      place: 'Project, QA Studio',
    },
    {
      title: 'Sign off',
      detail: 'Approve it, and the Product owner takes over.',
      place: 'Project, QA Studio',
    },
  ],
  admin: [
    {
      title: 'Create a team',
      detail: 'Use the + on the far left.',
    },
    {
      title: 'Add people to it',
      detail: 'They sign in with GitHub.',
      place: 'Open Teams',
      href: '/teams',
    },
    {
      title: 'Set roles',
      detail: 'Product owner, Developer, QA or Admin.',
      place: 'Open Admin',
      href: '/admin',
    },
    {
      title: 'Watch what needs attention',
      detail: 'Failing branches and broken pipelines show first.',
      place: 'Open Home',
      href: '/home',
    },
  ],
};

export const GUIDE_TOPICS: readonly GuideTopic[] = [
  {
    id: 'branches',
    title: 'Branches: dev, uat, main',
    points: [
      'dev is where finished work comes together.',
      'uat is where QA tests.',
      'main is production. Only PO Studio merges into it.',
    ],
  },
  {
    id: 'checks',
    title: 'What each check means',
    points: [
      'Access: the pipeline can reach the repository and its secrets.',
      'Quality: lint, types, unit tests, coverage and security.',
      'Package: the app builds and deploys.',
      'Verify: tests run against the deployed app.',
    ],
  },
  {
    id: 'failed-check',
    title: 'Fix a failed check',
    points: [
      'Open Pipeline in the Project and choose the red run.',
      'Read the failed step and its log.',
      'Push a fix to the same branch. The checks run again.',
    ],
  },
  {
    id: 'dev-lead',
    title: 'The dev lead',
    points: [
      'One Developer in a Project who approves pull requests into dev and uat.',
      'A Product owner or admin chooses them under Project members.',
      'New commits after an approval need another look.',
      'A Project without a dev lead works as before.',
    ],
  },
  {
    id: 'import-repository',
    title: 'Import a repository',
    points: [
      'Developers and admins use Import on the Projects page.',
      'The Board, code and commits work straight away.',
      'Nothing changes in GitHub.',
    ],
  },
  {
    id: 'import-stories',
    title: 'Import stories',
    points: [
      'Product owners and admins use Import on the Board.',
      'Use an Excel, CSV or TSV file with a Feature and a Story column.',
      'Stories that are already there are skipped.',
    ],
  },
  {
    id: 'roles',
    title: 'Who can do what',
    points: [
      'Product owner: Projects, stories, and the merge to main.',
      'Developer: repositories, pull requests and hosting.',
      'QA: testing and sign-off.',
      'Admin: everything, plus teams and roles.',
    ],
  },
];

export function topicFromHash(hash: string): string | null {
  const id = hash.replace(/^#/, '');
  return GUIDE_TOPICS.some((topic) => topic.id === id) ? id : null;
}
