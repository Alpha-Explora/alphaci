import type { CapabilitiesResponse } from '../../../../../../src/shared/api/contracts';
import { disabledCapabilities } from '../../../../../../src/features/capabilities/current/data/capabilities-repository';
import {
  capabilityAvailability,
  capabilityViewFlags,
} from '../../../../../../src/features/capabilities/current/model/capability-flags';

describe('client composition capability projection', () => {
  it('requires both backend membership and the backend-owned enabled field', () => {
    const withoutProjection: CapabilitiesResponse = {
      ...disabledCapabilities(),
      capabilityKeys: ['runtime.client-composition'],
    };
    const withProjection: CapabilitiesResponse = {
      ...withoutProjection,
      clientComposition: {
        enabled: true,
        clientId: 'northwind',
        displayName: 'Northwind Industries',
        edition: 'enterprise',
        disabledCapabilities: [],
      },
    };

    expect(
      capabilityViewFlags(withoutProjection).clientCompositionEnabled,
    ).toBe(false);
    expect(capabilityViewFlags(withProjection).clientCompositionEnabled).toBe(
      true,
    );
  });
});

describe('capabilityAvailability', () => {
  it('waits while the capability probe is in flight, whatever the flag says', () => {
    expect(capabilityAvailability('loading', false)).toBe('pending');
    expect(capabilityAvailability('loading', true)).toBe('pending');
  });

  it('follows the flag once the API has answered', () => {
    expect(capabilityAvailability('ready', true)).toBe('enabled');
    expect(capabilityAvailability('ready', false)).toBe('disabled');
  });

  it('treats a failed probe as off, as the optional features it hides are', () => {
    expect(capabilityAvailability('error', false)).toBe('disabled');
  });
});

describe('independent governance and managed-host controls', () => {
  it('reads governance and managed-host delivery on their own flags', () => {
    const base: CapabilitiesResponse = {
      ...disabledCapabilities(),
      qaChecklists: { enabled: true },
      envProvisioning: {
        ...disabledCapabilities().envProvisioning,
        enabled: true,
        modes: ['byo'],
      },
    };
    expect(capabilityViewFlags(base)).toMatchObject({
      releaseGovernanceEnabled: false,
      managedHostDeliveryEnabled: false,
      qaChecklistsEnabled: true,
      envProvisioningEnabled: true,
      deploymentOwnershipMode: 'byo',
    });
    expect(
      capabilityViewFlags({
        ...base,
        releaseGovernance: { enabled: true },
        managedHostDelivery: { enabled: true },
      }),
    ).toMatchObject({
      releaseGovernanceEnabled: true,
      managedHostDeliveryEnabled: true,
    });
  });
});
