'use client';

import type { ComponentType } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

import { WIZARD_STEPS } from './setup-tab-shared';
import { WizardStepActions } from './setup-wizard-actions';
import { SetupWizardDelivery } from './setup-wizard-delivery';
import type { WizardStepProps } from './setup-wizard-props';
import { SetupWizardRepository } from './setup-wizard-repository';
import { SetupWizardReview } from './setup-wizard-review';

function WizardProgressStep({
  activeStep,
  furthestStep,
  index,
  label,
  onSelect,
  ready,
}: Readonly<{
  activeStep: number;
  furthestStep: number;
  index: number;
  label: string;
  onSelect: (step: number) => void;
  ready: readonly boolean[];
}>) {
  const active = index === activeStep;
  const complete =
    !active && (index < activeStep || (index < furthestStep && ready[index]));
  const activeClass = active ? ' is-active' : '';
  const completeClass = complete ? ' is-complete' : '';

  return (
    <button
      type="button"
      className={`repo-wizard-progress__step${activeClass}${completeClass}`}
      aria-current={active ? 'step' : undefined}
      disabled={index > furthestStep}
      onClick={() => onSelect(index)}
    >
      <span className="repo-wizard-progress__number" aria-hidden="true">
        {complete ? '✓' : index + 1}
      </span>
      {label}
    </button>
  );
}

export function RepositoryCreationProgress({
  activeStep,
  furthestStep,
  isExistingMode,
  onSelect,
  ready,
}: Readonly<{
  activeStep: number;
  furthestStep: number;
  isExistingMode: boolean;
  onSelect: (step: number) => void;
  ready: readonly boolean[];
}>) {
  if (isExistingMode) {
    return null;
  }

  return (
    <nav
      className="repo-wizard-progress"
      aria-label="Repository creation progress"
    >
      {WIZARD_STEPS.map((label, index) => (
        <WizardProgressStep
          key={label}
          label={label}
          index={index}
          activeStep={activeStep}
          furthestStep={furthestStep}
          ready={ready}
          onSelect={onSelect}
        />
      ))}
    </nav>
  );
}

function wizardStepInitial(reducedMotion: boolean) {
  return reducedMotion ? false : { opacity: 0, y: 8 };
}

function wizardStepExit(reducedMotion: boolean) {
  return reducedMotion ? undefined : { opacity: 0, y: -6 };
}

const WIZARD_STEP_COMPONENTS: ComponentType<WizardStepProps>[] = [
  SetupWizardRepository,
  SetupWizardDelivery,
  SetupWizardReview,
];

function WizardActiveStep({
  activeWizardStep,
  stepProps,
}: Readonly<{
  activeWizardStep: number;
  stepProps: WizardStepProps;
}>) {
  const Step = WIZARD_STEP_COMPONENTS[activeWizardStep];
  if (!Step) {
    return null;
  }
  return <Step {...stepProps} />;
}

export interface NewRepoWizardProps extends WizardStepProps {
  activeWizardStep: number;
  isExistingMode: boolean;
  onBack: () => void;
  onNext: () => void;
  reducedMotion: boolean;
  wizardStepReady: readonly boolean[];
}

export function NewRepoWizard({
  activeWizardStep,
  isExistingMode,
  onBack,
  onNext,
  reducedMotion,
  wizardStepReady,
  ...stepProps
}: Readonly<NewRepoWizardProps>) {
  if (isExistingMode) {
    return null;
  }
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={`repository-wizard-step-${activeWizardStep}`}
        className="repo-wizard-step"
        initial={wizardStepInitial(reducedMotion)}
        animate={{ opacity: 1, y: 0 }}
        exit={wizardStepExit(reducedMotion)}
        transition={{ duration: 0.18 }}
      >
        <WizardActiveStep
          activeWizardStep={activeWizardStep}
          stepProps={stepProps}
        />
        <WizardStepActions
          createBlocker={stepProps.createBlocker}
          currentStepReady={Boolean(wizardStepReady[activeWizardStep])}
          finalCreateDisabled={stepProps.finalCreateDisabled}
          isCreatingProject={stepProps.isCreatingProject}
          isFirst={activeWizardStep === 0}
          isLast={activeWizardStep === WIZARD_STEPS.length - 1}
          onBack={onBack}
          onCreateProject={stepProps.onCreateProject}
          onNext={onNext}
        />
      </motion.div>
    </AnimatePresence>
  );
}
