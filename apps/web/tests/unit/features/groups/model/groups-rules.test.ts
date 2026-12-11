import {
  isAccessNotGranted,
  isGlobalCreatorRole,
  isGroupManagerRole,
  memberRoleLabel,
  projectStatusVariant,
  repoShortName,
} from '../../../../../src/features/groups/model/groups-rules';

describe('groups role rules', () => {
  it('treats admin and delegated_lead as group managers', () => {
    expect(isGroupManagerRole('admin')).toBe(true);
    expect(isGroupManagerRole('delegated_lead')).toBe(true);
  });

  it('denies member and viewer', () => {
    expect(isGroupManagerRole('member')).toBe(false);
    expect(isGroupManagerRole('viewer')).toBe(false);
    expect(isGroupManagerRole(null)).toBe(false);
  });

  it('restricts global creation to admins and leads', () => {
    expect(isGlobalCreatorRole('admin')).toBe(true);
    expect(isGlobalCreatorRole('lead')).toBe(true);
    expect(isGlobalCreatorRole('member')).toBe(false);
  });
});

describe('project status presentation', () => {
  it('maps lifecycle states to badge variants', () => {
    expect(projectStatusVariant('provisioned')).toBe('provisioned');
    expect(projectStatusVariant('provisioning')).toBe('provisioning');
    expect(projectStatusVariant('pending')).toBe('provisioning');
    expect(projectStatusVariant('failed')).toBe('failed');
    expect(projectStatusVariant('unknown')).toBe('failed');
  });
});

describe('isAccessNotGranted', () => {
  it('reports pending and active access as not granted when GitHub sync is stubbed', () => {
    expect(isAccessNotGranted(false, 'pending')).toBe(true);
    expect(isAccessNotGranted(false, 'active')).toBe(true);
  });

  it('keeps revoked and failed as they are when GitHub sync is stubbed', () => {
    expect(isAccessNotGranted(false, 'revoked')).toBe(false);
    expect(isAccessNotGranted(false, 'failed')).toBe(false);
  });

  it('never reports not granted when GitHub sync is live', () => {
    expect(isAccessNotGranted(true, 'pending')).toBe(false);
    expect(isAccessNotGranted(true, 'active')).toBe(false);
  });
});

describe('repoShortName', () => {
  it('returns the name after the owner slash', () => {
    expect(repoShortName('acme/orders-api')).toBe('orders-api');
  });

  it('falls back to the whole string when there is no slash', () => {
    expect(repoShortName('orders-api')).toBe('orders-api');
  });
});

describe('memberRoleLabel', () => {
  it("labels the global app role with the product's persona names", () => {
    expect(memberRoleLabel({ role: 'member', appRole: 'lead' })).toBe(
      'Product owner',
    );
    expect(memberRoleLabel({ role: 'member', appRole: 'admin' })).toBe('Admin');
    expect(memberRoleLabel({ role: 'admin', appRole: 'qa' })).toBe('QA Team');
    expect(memberRoleLabel({ role: 'admin', appRole: 'member' })).toBe(
      'Developer',
    );
  });

  it('falls back to the stored team-role label without an app role', () => {
    expect(memberRoleLabel({ role: 'delegated_lead' })).toBe('Delegated lead');
    expect(memberRoleLabel({ role: 'member', appRole: null })).toBe('Member');
  });
});
