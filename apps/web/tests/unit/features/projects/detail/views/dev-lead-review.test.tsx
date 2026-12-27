import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import type { PullRequestReview } from '../../../../../../src/shared/api/contracts';
import {
  ApprovalHold,
  DevLeadReview,
} from '../../../../../../src/features/projects/detail/views/workspace/dev-lead-review';

const REVIEW: PullRequestReview = {
  devLead: { login: 'dana', name: 'Dana Dev' },
  state: 'waiting',
  note: null,
  viewerIsDevLead: false,
  canReview: false,
  canMerge: false,
  canOverride: false,
};

describe('dev lead review on a pull request', () => {
  let host: HTMLDivElement;
  let root: Root;
  const vm = {
    review: jest.fn(() => Promise.resolve(true)),
    merge: jest.fn(),
    reviewing: false,
    merging: false,
    reviewError: null,
  };

  const button = (label: string) =>
    [...host.querySelectorAll('button')].find(
      (item) => item.textContent === label,
    );

  function type(value: string) {
    const input = host.querySelector('textarea')!;
    act(() => {
      Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        'value',
      )!.set!.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  function show(review: PullRequestReview | null) {
    act(() =>
      root.render(
        <DevLeadReview
          detail={
            { review, pullRequest: { author: 'sam', draft: false } } as never
          }
          vm={vm as never}
        />,
      ),
    );
  }

  beforeEach(() => {
    jest.clearAllMocks();
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it('shows nothing for a Project without a dev lead', () => {
    show(null);
    expect(host).toBeEmptyDOMElement();
  });

  it('tells others who it waits for, without review buttons', () => {
    show(REVIEW);
    expect(host).toHaveTextContent('Waiting for Dana Dev, the dev lead.');
    expect(host.querySelector('button')).toBeNull();
  });

  it('lets the dev lead approve, and asks what should change before sending it back', async () => {
    show({ ...REVIEW, viewerIsDevLead: true, canReview: true });
    expect(host.querySelector('textarea')).toBeNull();
    act(() => button('Approve')!.click());
    expect(vm.review).toHaveBeenCalledWith('approve', '');

    act(() => button('Request changes')!.click());
    expect(button('Send')).toBeDisabled();
    type('Add a test');
    await act(async () => button('Send')!.click());
    expect(vm.review).toHaveBeenLastCalledWith('request_changes', 'Add a test');
    expect(host.querySelector('textarea')).toBeNull();
  });

  it('keeps what was written when the review could not be sent', async () => {
    vm.review.mockResolvedValueOnce(false);
    show({ ...REVIEW, viewerIsDevLead: true, canReview: true });
    act(() => button('Request changes')!.click());
    type('Add a test');
    await act(async () => button('Send')!.click());
    expect(host.querySelector('textarea')).toHaveValue('Add a test');
  });

  it('stops offering Approve once it is approved', () => {
    show({
      ...REVIEW,
      state: 'approved',
      viewerIsDevLead: true,
      canReview: true,
      canMerge: true,
    });
    expect(button('Approve')).toBeUndefined();
    expect(button('Request changes')).toBeDefined();
  });

  it('gives only an admin a way past, with a reason', () => {
    act(() => root.render(<ApprovalHold review={REVIEW} vm={vm as never} />));
    expect(host).toHaveTextContent('You can merge once Dana Dev approves.');
    expect(button('Merge without approval')).toBeUndefined();

    act(() =>
      root.render(
        <ApprovalHold
          review={{ ...REVIEW, canOverride: true }}
          vm={vm as never}
        />,
      ),
    );
    act(() => button('Merge without approval')!.click());
    expect(button('Merge anyway')).toBeDisabled();
    type('Production is down right now');
    act(() => button('Merge anyway')!.click());
    expect(vm.merge).toHaveBeenCalledWith('Production is down right now');
  });
});
