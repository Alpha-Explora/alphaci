ALTER TABLE env_provisioning.project_deployment_targets
  ADD COLUMN IF NOT EXISTS render_service_type TEXT,
  ADD COLUMN IF NOT EXISTS render_instance_type TEXT,
  ADD COLUMN IF NOT EXISTS render_region TEXT,
  ADD COLUMN IF NOT EXISTS render_environment_name TEXT,
  ADD COLUMN IF NOT EXISTS docker_context TEXT,
  ADD COLUMN IF NOT EXISTS dockerfile_path TEXT;

UPDATE env_provisioning.project_deployment_targets
   SET render_service_type = provider_metadata ->> 'renderServiceType',
       render_instance_type = provider_metadata ->> 'renderInstanceType',
       render_region = provider_metadata ->> 'renderRegion',
       render_environment_name = provider_metadata ->> 'renderEnvironmentName',
       docker_context = provider_metadata ->> 'dockerContext',
       dockerfile_path = provider_metadata ->> 'dockerfilePath'
 WHERE provider_metadata ?| ARRAY[
         'renderServiceType', 'renderInstanceType', 'renderRegion',
         'renderEnvironmentName', 'dockerContext', 'dockerfilePath'
       ];

ALTER TABLE env_provisioning.project_deployment_targets
  DROP CONSTRAINT IF EXISTS project_deployment_targets_render_service_type_check,
  DROP CONSTRAINT IF EXISTS project_deployment_targets_render_environment_check;

ALTER TABLE env_provisioning.project_deployment_targets
  ADD CONSTRAINT project_deployment_targets_render_service_type_check
  CHECK (
    render_service_type IS NULL OR render_service_type IN (
      'web_service',
      'private_service',
      'background_worker',
      'cron_job'
    )
  ),
  ADD CONSTRAINT project_deployment_targets_render_environment_check
  CHECK (
    render_environment_name IS NULL OR render_environment_name IN (
      'dev',
      'test',
      'uat',
      'production'
    )
  );

CREATE INDEX IF NOT EXISTS idx_project_deployment_targets_render_service_type
  ON env_provisioning.project_deployment_targets (render_service_type)
  WHERE provider = 'render';

CREATE INDEX IF NOT EXISTS idx_project_deployment_targets_render_environment
  ON env_provisioning.project_deployment_targets (render_environment_name)
  WHERE provider = 'render';
