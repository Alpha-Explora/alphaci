import {
  getCurrentProjectsTourSteps,
  createCurrentProjectsTour,
} from '../../src/features/workflows/studio/views/tours/current-projects-tour';

const mockDriverInstance = {
  drive: jest.fn(),
  destroy: jest.fn(),
};
const mockDriver = jest.fn(
  (_config: Record<string, unknown>) => mockDriverInstance,
);

jest.mock('driver.js', () => ({
  driver: (config: Record<string, unknown>) => mockDriver(config),
}));

describe('getCurrentProjectsTourSteps', () => {
  it('returns a non-empty array of steps', () => {
    const steps = getCurrentProjectsTourSteps();
    expect(steps.length).toBeGreaterThan(0);
  });

  it('includes a step for the Projects heading', () => {
    const steps = getCurrentProjectsTourSteps();
    const step = steps.find((s) => s.element === "[data-tour='projects-list']");
    expect(step).toBeDefined();
    expect(step?.popover?.title).toBeTruthy();
  });

  it('has no step anchored to an element that no longer exists', () => {
    const steps = getCurrentProjectsTourSteps();
    expect(
      steps.find((s) => s.element === "[data-tour='subtab-bar']"),
    ).toBeUndefined();
  });

  it('includes a step for the project detail tabs', () => {
    const steps = getCurrentProjectsTourSteps();
    const step = steps.find(
      (s) => s.element === "[data-tour='project-detail-tabs']",
    );
    expect(step).toBeDefined();
  });

  it('includes a step for the deployment targets list', () => {
    const steps = getCurrentProjectsTourSteps();
    const step = steps.find(
      (s) => s.element === "[data-tour='deployment-targets']",
    );
    expect(step).toBeDefined();
  });

  it('has no step for the removed health checks', () => {
    const steps = getCurrentProjectsTourSteps();
    expect(
      steps.find((s) => s.element === "[data-tour='sync-health']"),
    ).toBeUndefined();
  });

  it('first step targets the Projects heading', () => {
    const steps = getCurrentProjectsTourSteps();
    expect(steps[0]?.element).toBe("[data-tour='projects-list']");
  });

  it('places the first step below the heading and points at the header picker', () => {
    const steps = getCurrentProjectsTourSteps();
    expect(steps[0]?.popover?.side).toBe('bottom');
    expect(steps[0]?.popover?.description).not.toMatch(/sidebar|dropdown/i);
    expect(steps[0]?.popover?.description).toMatch(/header/i);
  });

  it('every step has a non-empty popover title and description', () => {
    const steps = getCurrentProjectsTourSteps();
    for (const step of steps) {
      expect(step.popover?.title?.trim()).toBeTruthy();
      expect(step.popover?.description?.trim()).toBeTruthy();
    }
  });

  it('every step has a valid element selector string', () => {
    const steps = getCurrentProjectsTourSteps();
    for (const step of steps) {
      expect(typeof step.element).toBe('string');
      expect((step.element as string).length).toBeGreaterThan(0);
    }
  });
});

describe('createCurrentProjectsTour', () => {
  function injectAnchors() {
    for (const step of getCurrentProjectsTourSteps()) {
      const selector = step.element as string;
      const attrMatch = selector.match(/^\[([^=]+)='([^']+)'\]$/);
      if (attrMatch) {
        const el = document.createElement('div');
        el.setAttribute(attrMatch[1], attrMatch[2]);
        document.body.appendChild(el);
      }
    }
  }

  beforeEach(() => {
    mockDriver.mockClear();
    mockDriverInstance.drive.mockClear();
    mockDriverInstance.destroy.mockClear();
    injectAnchors();
  });

  afterEach(() => {
    document.body.replaceChildren();
  });

  it('calls driver() and returns the instance', () => {
    const onFinished = jest.fn();
    const instance = createCurrentProjectsTour({ onFinished });
    expect(mockDriver).toHaveBeenCalledTimes(1);
    expect(instance).toBe(mockDriverInstance);
  });

  it('passes showProgress and allowClose to driver()', () => {
    const onFinished = jest.fn();
    createCurrentProjectsTour({ onFinished });
    const config = mockDriver.mock.calls[0]![0];
    expect(config.showProgress).toBe(true);
    expect(config.allowClose).toBe(true);
  });

  it('passes all steps to driver() when all anchors are in the DOM', () => {
    const onFinished = jest.fn();
    createCurrentProjectsTour({ onFinished });
    const config = mockDriver.mock.calls[0]![0];
    expect(Array.isArray(config.steps)).toBe(true);
    expect((config.steps as unknown[]).length).toBe(
      getCurrentProjectsTourSteps().length,
    );
  });

  it('filters out steps whose anchor is absent from the DOM', () => {
    document.body.replaceChildren();
    const onFinished = jest.fn();
    createCurrentProjectsTour({ onFinished });
    const config = mockDriver.mock.calls[0]![0];
    expect((config.steps as unknown[]).length).toBe(1);
  });

  it('onDestroyed fires onFinished exactly once', () => {
    const onFinished = jest.fn();
    createCurrentProjectsTour({ onFinished });
    const config = mockDriver.mock.calls[0]![0];
    const onDestroyed = config.onDestroyed as () => void;

    onDestroyed();
    expect(onFinished).toHaveBeenCalledTimes(1);

    onDestroyed();
    expect(onFinished).toHaveBeenCalledTimes(1);
  });
});
