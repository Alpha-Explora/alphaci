import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import {
  GUIDE_ROLES,
  GUIDE_STEPS,
  GUIDE_TOPICS,
  topicFromHash,
} from '../../../../src/features/guide/overview/model/guide-content';
import { SignedInGuide } from '../../../../src/features/guide/overview/views/signed-in-guide';
import { PIPELINE_BRANCHES } from '../../../../src/shared/api/pipeline-branches';

describe('SignedInGuide', () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    window.location.hash = '';
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  const steps = () =>
    [...host.querySelectorAll('.guide-step strong')].map(
      (node) => node.textContent,
    );

  it("opens on the reader's own role, and shows another on request", () => {
    act(() => root.render(<SignedInGuide appRole="qa" />));
    expect(steps()).toEqual(GUIDE_STEPS.qa.map((step) => step.title));

    act(() => host.querySelector<HTMLButtonElement>('button')?.click());
    expect(steps()).toEqual(GUIDE_STEPS.lead.map((step) => step.title));
  });

  it('opens the topic a link points at', () => {
    window.location.hash = '#import-stories';
    act(() => root.render(<SignedInGuide appRole="lead" />));
    const open = [...host.querySelectorAll('details[open]')];
    expect(open.map((node) => node.id)).toEqual(['import-stories']);
    expect(topicFromHash('#nothing')).toBeNull();
  });

  it('covers every role and names the branches the pipeline uses', () => {
    for (const { role } of GUIDE_ROLES)
      expect(GUIDE_STEPS[role].length).toBeGreaterThan(0);
    const title = GUIDE_TOPICS.find(({ id }) => id === 'branches')?.title;
    for (const branch of PIPELINE_BRANCHES) expect(title).toContain(branch);
  });
});
