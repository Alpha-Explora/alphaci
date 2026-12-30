import { conflict } from '#kernel/http/coded-errors';
import { isMobileTemplate } from './mobile-builds.rules';

export function assertPipelineSetUp(project: {
  status?: string;
  template_id?: string;
}): void {
  if (isMobileTemplate(project.template_id)) {
    throw conflict(
      'MOBILE_PIPELINE',
      'This repository builds a mobile app. The web and API pipeline tools do not apply to it.',
    );
  }
  if (project.status !== 'connected') return;
  throw conflict(
    'PIPELINE_NOT_SET_UP',
    'Set up the pipeline for this repository first.',
  );
}
