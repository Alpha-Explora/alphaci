import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { AutomationStages } from '../../../../../src/features/checklists/studio/views/automation-panel';
import { normalizeRunAutomation } from '../../../../../src/features/checklists/model/qa-automation-rules';
import { qualitySuccess, verifyFailure } from '../qa-automation-fixtures';

let root: Root | null = null;

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
});

function render(node: React.ReactNode): HTMLElement {
  const container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(node));
  return container;
}

describe('QA Studio stage cards', () => {
  it("says 'No test counts reported' for a stage that sent no counts", () => {
    const automation = normalizeRunAutomation({
      verify: verifyFailure({ tests: null }),
      quality: null,
    });
    const view = render(
      <AutomationStages automation={automation} commitSha="abcdef1234567" />,
    );
    expect(view.textContent).toContain('No test counts reported');
  });

  it('says Verify did not run because Quality failed first, even when only Verify is shown', () => {
    const automation = normalizeRunAutomation({
      verify: null,
      quality: qualitySuccess({ status: 'failure' }),
    });
    const view = render(
      <AutomationStages
        automation={automation}
        commitSha="abcdef1234567"
        stages={['verify']}
      />,
    );
    expect(
      view.querySelector('.qa-auto-stage--missing')?.textContent,
    ).toContain('Not run: Quality failed on abcdef1 first');
  });

  it("keeps 'Not reported yet' for a Verify stage with nothing upstream to blame", () => {
    const automation = normalizeRunAutomation({
      verify: null,
      quality: qualitySuccess(),
    });
    const view = render(
      <AutomationStages automation={automation} commitSha="abcdef1234567" />,
    );
    expect(
      view.querySelector('.qa-auto-stage--missing')?.textContent,
    ).toContain('Not reported for abcdef1 yet');
  });
});
