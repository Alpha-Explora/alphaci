export type SpecialAccess = 'qa_release' | 'deployment_override';

export interface SpecialAccessResponse {
  specialAccess: SpecialAccess[];
}
