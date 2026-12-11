export interface ProjectRequirementsReadinessPort {
  isFeatureRuleEnabled(): boolean;

  countActiveFeatures(
    deliveryProjectIds: readonly string[],
  ): Promise<Map<string, number>>;
}

export const PROJECT_REQUIREMENTS_READINESS = Symbol(
  'ProjectRequirementsReadinessPort',
);
