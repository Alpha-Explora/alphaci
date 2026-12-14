import {
  deliveredBannerTitle,
  iterationStatusLabel,
  iterationTitle,
  normalizeCurrentIteration,
} from '../../../../../src/features/checklists/model/iteration-rules';
import {
  ITERATION_GOAL_MAX,
  iterationDeliveredOnText,
  iterationGoalError,
  iterationNextStep,
  normalizeStartedIteration,
  roleCanStartIteration,
  startErrorRefreshesOnClose,
  startIterationDescription,
  startIterationErrorMessage,
  startIterationInput,
  startIterationLabel,
  waitingForNextIterationText,
} from '../../../../../src/features/checklists/model/iteration-start-rules';
import {
  currentWire,
  DELIVERED_AT,
  deliveredWire,
  iterationWire,
  startableWire,
  waitingWire,
} from '../iteration-fixtures';
import { apiErrorWith } from '../qa-promotion-fixtures';

const current = normalizeCurrentIteration;

const WAITING_TEXT =
  'Version 3.0.0 was delivered on 14 Oct 2026. Waiting for the Product owner to start the next version.';

describe('normalizeCurrentIteration: whether the next version can start', () => {
  it('reads canStartNext', () => {
    expect(current(startableWire()).canStartNext).toBe(true);
    expect(current(waitingWire()).canStartNext).toBe(false);
  });
});

describe('iterationNextStep', () => {
  it('offers Start to a Product owner or admin the server lets start', () => {
    expect(
      iterationNextStep(current(startableWire()), 'lead', 'en-GB'),
    ).toEqual({
      kind: 'start',
      nextNumber: 4,
      text: 'Version 3.0.0 was delivered on 14 Oct 2026.',
    });
    expect(
      iterationNextStep(current(startableWire()), 'admin', 'en-GB').kind,
    ).toBe('start');
  });

  it('tells everyone the server does not let start that they wait', () => {
    for (const role of ['qa', 'member', 'lead', null] as const) {
      expect(iterationNextStep(current(waitingWire()), role, 'en-GB')).toEqual({
        kind: 'waiting',
        text: WAITING_TEXT,
      });
    }
  });

  it('says nothing while a version is active, or to a role that cannot start one', () => {
    expect(iterationNextStep(current(currentWire()), 'lead')).toEqual({
      kind: 'none',
    });
    expect(
      iterationNextStep(current(currentWire({ canStartNext: false })), 'qa'),
    ).toEqual({ kind: 'none' });
    expect(
      iterationNextStep(current(deliveredWire({ canStartNext: true })), 'lead')
        .kind,
    ).toBe('start');
    expect(iterationNextStep(current(startableWire()), 'qa')).toEqual({
      kind: 'none',
    });
    expect(iterationNextStep(null, 'lead')).toEqual({ kind: 'none' });
  });

  it('names the roles that start iterations', () => {
    expect(
      (['lead', 'admin', 'qa', 'member', null, undefined] as const).map(
        roleCanStartIteration,
      ),
    ).toEqual([true, true, false, false, false, false]);
  });
});

describe('the sentences', () => {
  it('waiting, with and without a date', () => {
    expect(
      waitingForNextIterationText(
        { number: 3, versionLabel: 'v3.0.0', deliveredAt: DELIVERED_AT },
        'en-GB',
      ),
    ).toBe(WAITING_TEXT);
    expect(waitingForNextIterationText({ number: 3, deliveredAt: null })).toBe(
      'Version 3 was delivered. Waiting for the Product owner to start the next version.',
    );
    expect(
      iterationDeliveredOnText({ number: 7, deliveredAt: 'not a date' }),
    ).toBe('Version 7 was delivered.');
  });

  it('the Start label, and the goal where the version is named', () => {
    expect(startIterationLabel(4)).toBe('Start version 4');
    expect(iterationTitle({ number: 4, goal: 'Loyalty points' })).toBe(
      'Version 4 · Loyalty points',
    );
    expect(iterationTitle({ number: 4, goal: '  ' })).toBe('Version 4');
    expect(
      iterationStatusLabel({
        number: 4,
        status: 'active',
        deliveredAt: null,
        goal: 'Loyalty points',
      }),
    ).toBe('Version 4 · Loyalty points · Active');
    expect(
      deliveredBannerTitle({
        number: 4,
        deliveredAt: null,
        deliveredByLogin: 'ana',
        goal: 'Loyalty points',
      }),
    ).toBe('Version 4 · Loyalty points delivered by @ana');
  });
});

describe('the goal and the request', () => {
  it('allows up to 120 characters, trimmed', () => {
    expect(ITERATION_GOAL_MAX).toBe(120);
    expect(iterationGoalError('x'.repeat(120))).toBeNull();
    expect(iterationGoalError(`  ${'x'.repeat(120)}  `)).toBeNull();
    expect(iterationGoalError('x'.repeat(121))).toBe(
      'A goal is at most 120 characters.',
    );
  });

  it('sends the trimmed goal only, left out when empty: nothing is carried over', () => {
    expect(startIterationInput('  Loyalty points ')).toEqual({
      goal: 'Loyalty points',
    });
    expect(startIterationInput('   ')).toEqual({});
  });

  it('reads the 201 answer', () => {
    const version = { major: 3, minor: 1, patch: 0, label: 'v3.1.0' };
    expect(
      normalizeStartedIteration({
        iteration: iterationWire({
          id: 'it-4',
          number: 4,
          versionLabel: 'v3.1.0',
          version,
          revisionType: 'minor',
          goal: 'Loyalty points',
        }),
      }),
    ).toEqual({
      iteration: {
        id: 'it-4',
        number: 4,
        status: 'active',
        versionLabel: 'v3.1.0',
        version,
        revisionType: 'minor',
        goal: 'Loyalty points',
        deliveredAt: null,
        deliveredByLogin: null,
      },
    });
  });

  it('says the new version starts empty and the delivered one keeps its work', () => {
    expect(startIterationDescription(2)).toBe(
      "Name what this version is for. Version 2 starts with an empty checklist: Version 1's requirements and QA results stay with Version 1, read-only.",
    );
  });
});

describe('startIterationErrorMessage', () => {
  it('maps the codes to product sentences, naming the active version when it can', () => {
    expect(
      startIterationErrorMessage(
        apiErrorWith(409, { code: 'ITERATION_ACTIVE', iterationNumber: 4 }),
      ),
    ).toBe(
      'Version 4 is still active. Deliver it before starting the next one.',
    );
    expect(
      startIterationErrorMessage(
        apiErrorWith(409, { code: 'ITERATION_ACTIVE' }),
      ),
    ).toBe(
      'This Project already has an active version. Deliver it before starting the next one.',
    );
    expect(
      startIterationErrorMessage(
        apiErrorWith(400, {
          code: 'ITERATION_CARRY_INVALID',
          message: 'server words',
          invalidIds: ['x'],
        }),
      ),
    ).toBe(
      'Items are no longer carried over: a new version starts with an empty checklist. Close this dialog, reload the page and start it again.',
    );
  });

  it("falls back on the status, then a retry, never the server's own words", () => {
    expect(
      startIterationErrorMessage(
        apiErrorWith(403, { message: 'Forbidden resource' }),
      ),
    ).toBe('Only a Product owner or admin can start the next version.');
    expect(startIterationErrorMessage(apiErrorWith(404))).toBe(
      'This Project could not be found, or you are no longer in its team.',
    );
    expect(startIterationErrorMessage(apiErrorWith(401))).toBe(
      'Your session has ended. Sign in again to start the next version.',
    );
    expect(
      startIterationErrorMessage(apiErrorWith(500, { message: 'boom' })),
    ).toBe('The next version could not be started. Try again in a moment.');
    expect(startIterationErrorMessage(new Error('offline'))).toBe(
      'The next version could not be started. Try again in a moment.',
    );
  });

  it('re-reads the Project on close only after ITERATION_ACTIVE', () => {
    expect(
      startErrorRefreshesOnClose(
        apiErrorWith(409, { code: 'ITERATION_ACTIVE' }),
      ),
    ).toBe(true);
    expect(
      startErrorRefreshesOnClose(
        apiErrorWith(400, { code: 'ITERATION_CARRY_INVALID' }),
      ),
    ).toBe(false);
  });
});
