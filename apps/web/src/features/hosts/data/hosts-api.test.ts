import { request } from '@/shared/api/request';
import {
  createHostEnrollment,
  listHosts,
  listLegacyHosts,
  revokeHost,
  isOnpremHostingAvailable,
} from './hosts-api';
import {
  assignHost,
  getAssignmentDefaults,
  unassignHost,
} from './assignments-api';
import {
  deleteCertificate,
  listCertificates,
  uploadCertificate,
} from './certificates-api';
jest.mock('@/shared/api/request', () => ({
  request: jest.fn().mockResolvedValue([]),
}));
it('requires the enabled on-prem provider, even when managed providers are available', async () => {
  const mockedRequest = jest.mocked(request);
  mockedRequest.mockResolvedValueOnce({
    providers: [
      { id: 'render', enabled: true },
      { id: 'onprem-compose', enabled: false },
    ],
  });
  expect(await isOnpremHostingAvailable()).toBe(false);
  mockedRequest.mockResolvedValueOnce({
    providers: [{ id: 'onprem-compose', enabled: true }],
  });
  expect(await isOnpremHostingAvailable()).toBe(true);
  mockedRequest.mockResolvedValueOnce({});
  expect(await isOnpremHostingAvailable()).toBe(false);
  mockedRequest.mockClear();
});
it('scopes inventory and enrollment to the explicit workspace and posts codes only in responses', async () => {
  await listHosts('workspace/a');
  await createHostEnrollment('w', {
    name: 'machine',
    platform: 'ubuntu',
    requestId: 'request',
  });
  await revokeHost('w', 'machine');
  expect(request).toHaveBeenNthCalledWith(
    1,
    '/workspaces/workspace%2Fa/onprem-hosts',
    { signal: undefined },
  );
  expect(request).toHaveBeenNthCalledWith(
    2,
    '/workspaces/w/onprem-host-enrollments',
    {
      method: 'POST',
      body: JSON.stringify({
        name: 'machine',
        platform: 'ubuntu',
        requestId: 'request',
      }),
    },
  );
});
it('reads legacy token-registered hosts for the explicit workspace', async () => {
  const mockedRequest = jest.mocked(request);
  mockedRequest.mockClear();
  await listLegacyHosts('workspace/a');
  expect(mockedRequest).toHaveBeenCalledWith(
    '/workspaces/workspace%2Fa/onprem-legacy-hosts',
    { signal: undefined },
  );
});
it('sends tunnel ingress with no public URL, since the machine creates it', async () => {
  const input: Parameters<typeof assignHost>[2] = {
    expectedAssignmentId: null,
    requestId: 'request',
    config: {
      ports: [{ slot: 'frontend', containerPort: 3000 }],
      health: [{ slot: 'frontend', path: '/' }],
      ingress: { mode: 'tunnel', publicUrl: null },
    },
  };
  await assignHost('p', 'e', input);
  expect(request).toHaveBeenLastCalledWith(
    '/projects/p/environments/e/host-assignment',
    { method: 'POST', body: JSON.stringify(input) },
  );
});

it('passes explicit comparison and request id without another project creation', async () => {
  const input = {
    machineId: 'm',
    expectedAssignmentId: 'old',
    requestId: 'request',
    config: {
      ports: [],
      health: [],
      ingress: { mode: 'direct' as const, publicUrl: null },
    },
  };
  await assignHost('p', 'e', input);
  await unassignHost('p', 'e', 'old');
  expect(request).toHaveBeenCalledWith(
    '/projects/p/environments/e/host-assignment',
    { method: 'POST', body: JSON.stringify(input) },
  );
  expect(request).toHaveBeenCalledWith(
    '/projects/p/environments/e/host-assignment',
    { method: 'DELETE', body: JSON.stringify({ expectedAssignmentId: 'old' }) },
  );
});

it("reads an environment's assignment defaults from the backend", async () => {
  await getAssignmentDefaults('p', 'e/1');
  expect(request).toHaveBeenLastCalledWith(
    '/projects/p/environments/e%2F1/host-assignment/defaults',
  );
});

it('scopes certificates to the workspace and sends uploads as JSON', async () => {
  const upload = { name: 'Orders', pfxBase64: 'AAEC', password: 'p' };
  await listCertificates('w/1');
  expect(request).toHaveBeenLastCalledWith(
    '/workspaces/w%2F1/onprem-certificates',
    { signal: undefined },
  );
  await uploadCertificate('w', upload);
  expect(request).toHaveBeenLastCalledWith(
    '/workspaces/w/onprem-certificates',
    {
      method: 'POST',
      body: JSON.stringify(upload),
    },
  );
  await deleteCertificate('w', 'c/1');
  expect(request).toHaveBeenLastCalledWith(
    '/workspaces/w/onprem-certificates/c%2F1',
    { method: 'DELETE' },
  );
});
