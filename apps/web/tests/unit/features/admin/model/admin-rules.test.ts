import {
  adminTabs,
  canAccessAdmin,
  describeRoleError,
  FEEDBACK_STATUS_TEXT,
  isSuperAdmin,
  NEXT_FEEDBACK_STATUS,
  ROLE_ORDER,
} from '../../../../../src/features/admin/model/admin-rules';
import { ApiError } from '../../../../../src/shared/api/request';

describe('admin access rules', () => {
  it('grants access to app-role admins', () => {
    expect(canAccessAdmin({ authenticated: true, appRole: 'admin' })).toBe(
      true,
    );
  });

  it('grants access to super admins', () => {
    expect(
      canAccessAdmin({ authenticated: true, platformRole: 'super_admin' }),
    ).toBe(true);
  });

  it('denies leads and members even with a legacy platform-admin row', () => {
    expect(
      canAccessAdmin({
        authenticated: true,
        appRole: 'lead',
        platformRole: 'admin',
      }),
    ).toBe(false);
    expect(canAccessAdmin({ authenticated: true, appRole: 'member' })).toBe(
      false,
    );
  });

  it('denies signed-out users', () => {
    expect(canAccessAdmin(null)).toBe(false);
    expect(canAccessAdmin({ authenticated: false, appRole: 'admin' })).toBe(
      false,
    );
  });

  it('identifies super admins only', () => {
    expect(isSuperAdmin({ platformRole: 'super_admin' })).toBe(true);
    expect(isSuperAdmin({ platformRole: 'admin' })).toBe(false);
    expect(isSuperAdmin(null)).toBe(false);
  });

  it('orders roles most-privileged first', () => {
    expect(ROLE_ORDER).toEqual(['admin', 'lead', 'qa', 'member']);
  });
});

describe('admin tabs', () => {
  it('hides Organizations until the server allows more than one', () => {
    const labels = (organizations: boolean) =>
      adminTabs({ organizations, instances: false }).map(({ label }) => label);

    expect(labels(false)).toEqual(['Users', 'Feedback', 'System']);
    expect(labels(true)).toEqual([
      'Users',
      'Organizations',
      'Feedback',
      'System',
    ]);
  });

  it('ends with Instances for a super admin', () => {
    expect(
      adminTabs({ organizations: false, instances: true }).at(-1)?.label,
    ).toBe('Instances');
  });

  it.each([
    ['/admin', 'Users'],
    ['/admin/users/user-1', 'Users'],
    ['/admin/feedback', 'Feedback'],
    ['/admin/organizations', 'Organizations'],
  ])('marks one tab for %s', (pathname, label) => {
    expect(
      adminTabs({ organizations: true, instances: true })
        .filter((tab) => tab.isActive(pathname))
        .map((tab) => tab.label),
    ).toEqual([label]);
  });
});

describe('feedback triage cycle', () => {
  it('names the step its button takes', () => {
    expect(FEEDBACK_STATUS_TEXT.open.next).toBe('Start review');
    expect(FEEDBACK_STATUS_TEXT.dismissed.next).toBe('Reopen');
  });

  it('advances every status and wraps from dismissed', () => {
    expect(NEXT_FEEDBACK_STATUS.open).toBe('in_review');
    expect(NEXT_FEEDBACK_STATUS.in_review).toBe('resolved');
    expect(NEXT_FEEDBACK_STATUS.resolved).toBe('dismissed');
    expect(NEXT_FEEDBACK_STATUS.dismissed).toBe('open');
  });
});

describe('describeRoleError', () => {
  it('prefers the backend message', () => {
    const cause = new ApiError('nope', 400, { message: 'last admin' });
    expect(describeRoleError(cause)).toBe('last admin');
  });

  it('special-cases 403', () => {
    const cause = new ApiError('forbidden', 403);
    expect(describeRoleError(cause)).toBe('you need platform-admin access.');
  });

  it('falls back for unknown errors', () => {
    expect(describeRoleError(new Error('boom'))).toBe(
      'unexpected error. Please try again.',
    );
  });
});
