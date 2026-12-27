'use client';

import { useId } from 'react';

import type { WizardStepProps } from './setup-wizard-props';

interface WizardStepActionsProps extends Pick<
  WizardStepProps,
  | 'createBlocker'
  | 'finalCreateDisabled'
  | 'isCreatingProject'
  | 'onCreateProject'
> {
  currentStepReady: boolean;
  isFirst: boolean;
  isLast: boolean;
  onBack: () => void;
  onNext: () => void;
}

function CreateRepositoryButton({
  describedBy,
  finalCreateDisabled,
  isCreatingProject,
  onCreateProject,
}: Readonly<
  Pick<
    WizardStepActionsProps,
    'finalCreateDisabled' | 'isCreatingProject' | 'onCreateProject'
  > & { describedBy: string | undefined }
>) {
  return (
    <button
      type="button"
      className="primary-button"
      data-testid="setup-project-button"
      aria-describedby={describedBy}
      disabled={finalCreateDisabled}
      onClick={() => void onCreateProject()}
    >
      {isCreatingProject ? (
        <span className="btn-spinner" aria-hidden="true" />
      ) : null}
      {isCreatingProject ? 'Creating…' : 'Create repository'}
    </button>
  );
}

export function WizardStepActions({
  createBlocker,
  currentStepReady,
  finalCreateDisabled,
  isCreatingProject,
  isFirst,
  isLast,
  onBack,
  onCreateProject,
  onNext,
}: Readonly<WizardStepActionsProps>) {
  const blockerId = useId();
  const blocker = isLast ? createBlocker : null;
  return (
    <>
      {blocker ? (
        <p
          className="wizard-notice wizard-notice--alert repo-wizard-blocker"
          id={blockerId}
          role="alert"
        >
          {blocker}
        </p>
      ) : null}
      <div className="repo-wizard-actions">
        {isFirst ? null : (
          <button type="button" className="ghost-button" onClick={onBack}>
            Back
          </button>
        )}
        {isLast ? (
          <CreateRepositoryButton
            describedBy={blocker ? blockerId : undefined}
            finalCreateDisabled={finalCreateDisabled}
            isCreatingProject={isCreatingProject}
            onCreateProject={onCreateProject}
          />
        ) : (
          <button
            type="button"
            className="primary-button"
            disabled={!currentStepReady}
            onClick={onNext}
          >
            Continue
          </button>
        )}
      </div>
    </>
  );
}
