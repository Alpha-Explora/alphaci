import type { ClientPolicyRegistry } from '#kernel/composition/client-policy.types.js';

export const CLIENT_POLICIES: ClientPolicyRegistry = {
  'st-peter': {
    clientId: 'st-peter',
    displayName: 'St. Peter',
    edition: 'enterprise',
    disabledCapabilities: [],
  },
  'alphaexplora-internal': {
    clientId: 'alphaexplora-internal',
    displayName: 'Alpha Explora (internal)',
    edition: 'enterprise',
    disabledCapabilities: [],
  },
};
