import { driver, type DriveStep, type Driver } from 'driver.js';

export interface TourCallbacks {
  onFinished: () => void;
}

const PROJECTS_LIST_SELECTOR = "[data-tour='projects-list']";

function buildSteps(): DriveStep[] {
  return [
    {
      element: PROJECTS_LIST_SELECTOR,
      popover: {
        title: "Your team's Projects",
        description:
          "These are the Projects of the team selected in the column on the far left — switch team there. Each card opens its Project; Manage opens its repositories and checklists. A Product owner's Create project starts a new, empty Project; a Developer's Add repository, on a card or in Manage, puts a repository in one.",
        side: 'bottom',
        align: 'start',
      },
    },
    {
      element: "[data-tour='project-detail-tabs']",
      popover: {
        title: 'Project sections',
        description:
          'Everything about this project lives here, grouped by what you came to do. Work holds Overview, Code and Pull requests. Pipeline holds the runs and the workflow configuration behind them. Delivery holds Hosting and Environment. Records is the audit trail, and Configuration is Settings — including deleting the project. Nothing sits outside these sections.',
        side: 'right',
        align: 'start',
      },
    },
    {
      element: "[data-tour='deployment-targets']",
      popover: {
        title: 'Deployment targets',
        description:
          'Deployment targets link your repository to a hosting provider such as Render. Each target shows which slot (test/uat/main) and branch it tracks. Use Edit to update settings, Sync to pull the latest provider state, or Detach to disconnect ALPHACI from a provider project.',
        side: 'top',
        align: 'start',
      },
    },
  ];
}

export function filterStepsForDom(steps: DriveStep[]): DriveStep[] {
  return steps.filter((step) => {
    const selector = step.element as string | undefined;
    if (!selector) return true;
    if (selector === PROJECTS_LIST_SELECTOR) return true;
    return document.querySelector(selector) !== null;
  });
}

export function createCurrentProjectsTour(callbacks: TourCallbacks): Driver {
  let finished = false;

  function finish() {
    if (finished) return;
    finished = true;
    callbacks.onFinished();
  }

  const steps = filterStepsForDom(buildSteps());

  return driver({
    showProgress: true,
    allowClose: true,
    smoothScroll: true,
    showButtons: ['next', 'previous', 'close'],
    steps,
    onDestroyed: finish,
  });
}

export function getCurrentProjectsTourSteps(): DriveStep[] {
  return buildSteps();
}
