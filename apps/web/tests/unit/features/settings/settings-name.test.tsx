import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { SettingsName } from '@/features/settings/account/views/settings-name';

const USER = {
  id: 'user-1',
  login: 'lloydlim1',
  name: 'LloydLim1',
  onboardingCompleted: true,
  isInternal: true,
};

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const button = (label: string) =>
  [...host.querySelectorAll('button')].find(
    ({ textContent }) => textContent === label,
  )!;

async function submit(value: string) {
  const input = host.querySelector('input')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => host.querySelector('form')!.requestSubmit());
}

describe('SettingsName', () => {
  it('saves the typed name and closes', async () => {
    const onSave = jest.fn().mockResolvedValue(null);
    act(() => root.render(<SettingsName user={USER} onSave={onSave} />));
    expect(host.querySelector('h2')?.textContent).toBe('LloydLim1');
    act(() => button('Edit name').click());
    expect(host.querySelector('input')?.value).toBe('');
    expect(host.querySelector('input')?.placeholder).toBe('LloydLim1');
    await submit(' Lloyd Lim ');
    expect(onSave).toHaveBeenCalledWith('Lloyd Lim');
    expect(host.querySelector('form')).toBeNull();
  });

  it('clears a chosen name', async () => {
    const onSave = jest.fn().mockResolvedValue(null);
    const user = { ...USER, name: 'Lloyd Lim', chosenName: 'Lloyd Lim' };
    act(() => root.render(<SettingsName user={user} onSave={onSave} />));
    act(() => button('Edit name').click());
    expect(host.querySelector('input')?.value).toBe('Lloyd Lim');
    await submit('  ');
    expect(onSave).toHaveBeenCalledWith(null);
  });

  it('stays open and says why when the name is refused', async () => {
    const onSave = jest.fn().mockResolvedValue('Use at least one letter.');
    act(() => root.render(<SettingsName user={USER} onSave={onSave} />));
    act(() => button('Edit name').click());
    await submit('123');
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(
      'Use at least one letter.',
    );
    expect(host.querySelector('input')?.value).toBe('123');
  });
});
