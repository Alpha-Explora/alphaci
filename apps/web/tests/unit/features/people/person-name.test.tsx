import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { peopleNamesRepository } from '@/features/people/data/people-names-repository';
import { PersonName, refreshNames } from '@/features/people/names';

jest.mock('@/features/people/data/people-names-repository', () => ({
  peopleNamesRepository: { list: jest.fn() },
}));

const list = jest.mocked(peopleNamesRepository.list);
let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement('div');
  root = createRoot(host);
});
afterEach(() => act(() => root.unmount()));

describe('PersonName', () => {
  it('asks once, shows the username until then, and the name after', async () => {
    list.mockResolvedValue(new Map([['lloydlim1', 'Lloyd Lim']]));
    await act(async () =>
      root.render(
        <>
          <PersonName login="LloydLim1" />
          {' / '}
          <PersonName login="LloydLim1" withUsername />
          {' / '}
          <PersonName login="octocat" withUsername />
        </>,
      ),
    );
    expect(host.textContent).toBe('Lloyd Lim / Lloyd Lim @LloydLim1 / octocat');
    expect(list).toHaveBeenCalledTimes(1);
  });

  it('keeps the names it has when the list does not load', async () => {
    list.mockRejectedValue(new Error('offline'));
    act(() => root.render(<PersonName login="lloydlim1" />));
    await act(() => refreshNames());
    expect(host.textContent).toBe('Lloyd Lim');
  });
});
