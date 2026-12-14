import { useCapabilities } from '@/features/capabilities/current';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { qaPromotionRepository } from '../../../../../src/features/checklists/data/qa-promotion-repository';
import { useQaPromotionViewModel } from '../../../../../src/features/checklists/studio/view-models/use-qa-promotion-view-model';
import type { AppRole } from '../../../../../src/shared/api/contracts';
import {
  apiErrorWith,
  HEAD_SHA,
  promotionWire,
  readyWire,
} from '../qa-promotion-fixtures';

jest.mock('@/features/capabilities/current', () => ({
  useCapabilities: jest.fn(() => ({ releaseGovernanceEnabled: true })),
}));

jest.mock(
  '../../../../../src/features/checklists/data/qa-promotion-repository',
  () => ({
    qaPromotionRepository: {
      promotion: jest.fn(),
      mergePromotion: jest.fn(),
      updateItem: jest.fn(),
    },
  }),
);

const repo = qaPromotionRepository as jest.Mocked<typeof qaPromotionRepository>;

let root: Root | null = null;

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  jest.clearAllMocks();
});

function renderHook<P, T>(useHook: (props: P) => T, initial: P) {
  let latest: T | undefined;
  const record = (value: T) => {
    latest = value;
  };
  function Probe({
    props,
    onRender,
  }: {
    props: P;
    onRender: (value: T) => void;
  }) {
    onRender(useHook(props));
    return null;
  }
  const container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(<Probe props={initial} onRender={record} />));
  return {
    current: () => latest as T,
    rerender: (props: P) =>
      act(() => root!.render(<Probe props={props} onRender={record} />)),
  };
}

async function flush() {
  for (let i = 0; i < 3; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

type PromotionProps = {
  role: AppRole;
  watch: string | null;
  enabled?: boolean;
};

function promotionHook(props: PromotionProps) {
  return renderHook(
    (p: PromotionProps) =>
      useQaPromotionViewModel({
        projectId: 'p1',
        enabled: p.enabled ?? true,
        appRole: p.role,
        watch: p.watch,
      }),
    props,
  );
}

describe('useQaPromotionViewModel — status', () => {
  it('keeps readiness readable but cannot merge when governance is disabled', async () => {
    jest.mocked(useCapabilities).mockReturnValue({
      ...useCapabilities(),
      releaseGovernanceEnabled: false,
    });
    repo.promotion.mockResolvedValue(readyWire());
    const vm = promotionHook({ role: 'lead', watch: null });
    await flush();
    expect(vm.current().status).toBe('ready');
    expect(vm.current().canMerge).toBe(false);
    act(() => vm.current().openConfirm());
    await act(async () => vm.current().confirmMerge());
    expect(repo.mergePromotion).not.toHaveBeenCalled();
    jest.mocked(useCapabilities).mockReturnValue({
      ...useCapabilities(),
      releaseGovernanceEnabled: true,
    });
  });
  it('loads and normalises the status; a lead the server allows is offered a disabled button with the reason', async () => {
    repo.promotion.mockResolvedValue(promotionWire());
    const vm = promotionHook({ role: 'lead', watch: null });
    expect(vm.current().status).toBe('loading');
    await flush();
    expect(vm.current().status).toBe('ready');
    expect(vm.current().data?.scope).toBe('project');
    expect(vm.current().canMerge).toBe(true);
    expect(vm.current().disabledReason).toBe(
      'Merging opens once QA signs the Project off Approved on its current uat build.',
    );
  });

  it('offers QA Team the action when the server gate permits it', async () => {
    repo.promotion.mockResolvedValue(readyWire());
    const vm = promotionHook({ role: 'qa', watch: null });
    await flush();
    expect(vm.current().canMerge).toBe(true);
  });

  it('reads a 404 as a Project that is gone, and a failure as an error to retry', async () => {
    repo.promotion.mockRejectedValue(apiErrorWith(404));
    const missing = promotionHook({ role: 'lead', watch: null });
    await flush();
    expect(missing.current().status).toBe('error');
    expect(missing.current().error).toMatch(
      /could not be found, or you are no longer in its team/,
    );

    repo.promotion.mockRejectedValue(apiErrorWith(500));
    const failing = promotionHook({ role: 'lead', watch: null });
    await flush();
    expect(failing.current().status).toBe('error');
    expect(failing.current().error).toBe(
      'Production readiness could not be loaded. Try again in a moment.',
    );
  });

  it('does not load while disabled', () => {
    const vm = promotionHook({ role: 'lead', watch: null, enabled: false });
    expect(vm.current().status).toBe('idle');
    expect(repo.promotion).not.toHaveBeenCalled();
  });

  it('re-reads when the watched run is signed off or reopened, but not when a run first appears', async () => {
    repo.promotion.mockResolvedValue(promotionWire());
    const vm = promotionHook({ role: 'lead', watch: null });
    await flush();
    expect(repo.promotion).toHaveBeenCalledTimes(1);
    vm.rerender({ role: 'lead', watch: 'run-1|open|' });
    await flush();
    expect(repo.promotion).toHaveBeenCalledTimes(1);
    repo.promotion.mockResolvedValue(readyWire());
    vm.rerender({ role: 'lead', watch: 'run-1|signed_off|signoff-1' });
    await flush();
    expect(repo.promotion).toHaveBeenCalledTimes(2);
    expect(vm.current().data?.eligible).toBe(true);
    vm.rerender({ role: 'lead', watch: 'run-1|open|' });
    await flush();
    expect(repo.promotion).toHaveBeenCalledTimes(3);
  });
});

describe('useQaPromotionViewModel — merge', () => {
  async function readyLead() {
    repo.promotion.mockResolvedValue(readyWire());
    const vm = promotionHook({ role: 'lead', watch: null });
    await flush();
    act(() => vm.current().openConfirm());
    expect(vm.current().mergeState).toBe('confirming');
    return vm;
  }

  it('will not open the confirmation while not eligible', async () => {
    repo.promotion.mockResolvedValue(promotionWire());
    const vm = promotionHook({ role: 'lead', watch: null });
    await flush();
    act(() => vm.current().openConfirm());
    expect(vm.current().mergeState).toBe('idle');
    await act(async () => vm.current().confirmMerge());
    expect(repo.mergePromotion).not.toHaveBeenCalled();
  });

  it("merged: shows the merge commit, then reads the server's refreshed status", async () => {
    const vm = await readyLead();
    let resolve!: (value: unknown) => void;
    repo.mergePromotion.mockReturnValue(
      new Promise((r) => (resolve = r)) as never,
    );
    let pending!: Promise<void>;
    act(() => {
      pending = vm.current().confirmMerge();
    });
    expect(vm.current().mergeState).toBe('merging');
    repo.promotion.mockResolvedValue(readyWire({ repositoryDelivered: true }));
    await act(async () => {
      resolve({
        merged: true,
        sha: '5555555abcdef',
        message: 'Pull Request successfully merged',
        pullRequest: { number: 42, url: 'https://github.com/t/s/pull/42' },
      });
      await pending;
    });
    await flush();
    expect(vm.current().mergeState).toBe('idle');
    expect(vm.current().outcome).toEqual({
      kind: 'merged',
      headSha: HEAD_SHA,
      result: {
        merged: true,
        sha: '5555555abcdef',
        message: 'Pull Request successfully merged',
        pullRequest: { number: 42, url: 'https://github.com/t/s/pull/42' },
        alreadyInMain: false,
      },
    });
    expect(repo.promotion).toHaveBeenCalledTimes(2);
    expect(vm.current().disabledReason).toBe(
      'uat @ 9f8e7d6 is already merged into main.',
    );
  });

  it("refused: keeps GitHub's words verbatim and refreshes", async () => {
    const vm = await readyLead();
    repo.mergePromotion.mockResolvedValue({
      merged: false,
      how: null,
      sha: null,
      message:
        'At least 1 approving review is required by reviewers with write access.',
      pullRequest: { number: 42, url: 'https://github.com/t/s/pull/42' },
    });
    await act(async () => vm.current().confirmMerge());
    await flush();
    const outcome = vm.current().outcome;
    expect(outcome?.kind).toBe('refused');
    expect(outcome?.kind === 'refused' && outcome.result.message).toBe(
      'At least 1 approving review is required by reviewers with write access.',
    );
    expect(vm.current().mergeState).toBe('idle');
    expect(repo.promotion).toHaveBeenCalledTimes(2);
    expect(vm.current().disabledReason).toBeNull();
  });

  it.each([
    ['QA_UAT_MOVED', 'moved', true],
    ['QA_PROMOTION_BLOCKED', 'blocked', true],
    ['GITHUB_REAUTH', 'reauth', false],
  ])(
    '%s closes the dialog with the explanation (refresh: %s)',
    async (code, kind, refreshes) => {
      const vm = await readyLead();
      repo.mergePromotion.mockRejectedValue(
        apiErrorWith(409, {
          code,
          message: 'server says',
          reasons: ['Smoke moved'],
        }),
      );
      await act(async () => vm.current().confirmMerge());
      await flush();
      const outcome = vm.current().outcome;
      expect(outcome?.kind).toBe('error');
      expect(outcome?.kind === 'error' && outcome.error.kind).toBe(kind);
      expect(vm.current().mergeState).toBe('idle');
      expect(repo.promotion).toHaveBeenCalledTimes(refreshes ? 2 : 1);
      expect(vm.current().signInHref).toBe('/login?next=/projects/p1');
    },
  );

  it('a transient failure stays in the dialog to retry', async () => {
    const vm = await readyLead();
    repo.mergePromotion.mockRejectedValue(new Error('network down'));
    await act(async () => vm.current().confirmMerge());
    expect(vm.current().mergeState).toBe('confirming');
    expect(vm.current().dialogError).toBe(
      'The merge could not be completed. Try again in a moment.',
    );
    expect(vm.current().outcome).toBeNull();
    act(() => vm.current().cancelConfirm());
    expect(vm.current().mergeState).toBe('idle');
    expect(vm.current().dialogError).toBeNull();
  });
});
