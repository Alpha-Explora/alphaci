import { projectDeliveryState } from '../../../../../src/features/checklists/model/iteration-rules';
import { projectReasons } from '../../../../../src/features/checklists/model/qa-promotion-rules';
import { showsRepositories } from '../../../../../src/features/checklists/model/studio-role-rules';
import {
  historyMetaLabel,
  historyNoReportText,
  historySignoffLabel,
  normalizeIterationHistory,
} from '../../../../../src/features/checklists/model/iteration-history-rules';
import type { ProjectIterationWire } from '../../../../../src/shared/api/contracts';

const ONE: ProjectIterationWire = {
  id: 'it-1',
  deliveryProjectId: 'dp-1',
  number: 1,
  status: 'delivered',
  versionLabel: 'v1.0.0',
  version: { major: 1, minor: 0, patch: 0, label: 'v1.0.0' },
  revisionType: 'major',
  goal: null,
  startedAt: '2026-10-02T13:36:19.000Z',
  startedBy: { id: 'u-1', login: 'lloyd' },
  deliveredAt: '2026-10-15T04:59:26.000Z',
  deliveredBy: { id: 'u-2', login: 'ana' },
  signoffRunId: 'run-9',
};

const TWO: ProjectIterationWire = {
  id: 'it-2',
  deliveryProjectId: 'dp-1',
  number: 2,
  status: 'active',
  versionLabel: 'v1.1.0',
  version: { major: 1, minor: 1, patch: 0, label: 'v1.1.0' },
  revisionType: 'minor',
  goal: 'Loyalty points',
  startedAt: '2026-10-16T08:00:00.000Z',
  startedBy: { id: 'u-1', login: 'lloyd' },
  deliveredAt: null,
  deliveredBy: null,
  signoffRunId: null,
};

describe('normalizeIterationHistory', () => {
  it('reads every iteration, newest first, with who started and delivered it and its sign-off run', () => {
    const history = normalizeIterationHistory({ iterations: [ONE, TWO] });
    expect(history.map((iteration) => iteration.number)).toEqual([2, 1]);
    expect(history[1]).toMatchObject({
      id: 'it-1',
      status: 'delivered',
      startedAt: '2026-10-02T13:36:19.000Z',
      startedByLogin: 'lloyd',
      deliveredByLogin: 'ana',
      signoffRunId: 'run-9',
    });
    expect(history[0]).toMatchObject({
      goal: 'Loyalty points',
      signoffRunId: null,
    });
  });
});

describe('the History sentences', () => {
  const [two, one] = normalizeIterationHistory({ iterations: [ONE, TWO] });

  it('says when and by whom a version was delivered, and when it started', () => {
    expect(historyMetaLabel(one!, 'en-GB')).toBe(
      'Delivered 15 Oct 2026 by @ana · started 2 Oct 2026',
    );
    expect(historyMetaLabel(two!, 'en-GB')).toBe(
      'In progress · started 16 Oct 2026',
    );
  });

  it('points the active version to Checklists, and names a delivery without a sign-off', () => {
    expect(historyNoReportText(two!)).toBe(
      'This version is in progress. Its requirements, progress and QA testing are on the Checklists tab.',
    );
    expect(historyNoReportText(one!)).toBeNull();
    expect(
      historyNoReportText({ status: 'delivered', signoffRunId: null }),
    ).toBe('No QA sign-off was recorded for this version.');
  });

  it('names who signed off and when', () => {
    expect(
      historySignoffLabel(
        { signedBy: { login: 'ana-qa' }, signedAt: '2026-10-15T04:58:07.000Z' },
        'en-GB',
      ),
    ).toBe('Signed off by @ana-qa on 15 Oct 2026');
    expect(historySignoffLabel({ signedBy: null, signedAt: null })).toBe(
      'Signed off',
    );
  });
});

describe('the Project view: no repositories for Product owners and the QA Team', () => {
  it('shows repositories to Developers, admins and an unknown session only', () => {
    expect(
      ['lead', 'qa', 'member', 'admin', null, undefined].map((role) =>
        showsRepositories(role as never),
      ),
    ).toEqual([false, false, true, true, true, true]);
  });

  it("puts the Project's place on the way to main in one row", () => {
    expect(
      projectDeliveryState([{ delivered: false }, { delivered: false }]).label,
    ).toBe('Not in main yet');
    expect(
      projectDeliveryState([{ delivered: true }, { delivered: false }]).label,
    ).toBe('Partly in main: Merge to main finishes it');
    expect(projectDeliveryState([{ delivered: true }]).label).toBe('In main');
  });

  it("rewrites the server's per-repository reasons in Project words, once each", () => {
    expect(
      projectReasons([
        'Project run is stale: "api" moved from aaaaaaa to bbbbbbb',
        'Project run is stale: "web" moved from ccccccc to ddddddd',
        'Could not read the uat head of "web"',
        'Latest sign-off is Rejected',
      ]),
    ).toEqual([
      "The Project's code on uat changed since QA signed it off.",
      "ALPHACI could not read the Project's uat build. Try again in a moment.",
      'Latest sign-off is Rejected',
    ]);
  });
});
