DO $$
BEGIN
  UPDATE env_provisioning.project_deployment_targets
     SET provider_metadata = COALESCE(provider_metadata, '{}'::jsonb)
       || jsonb_strip_nulls(jsonb_build_object(
            'renderServiceType', render_service_type,
            'renderInstanceType', render_instance_type,
            'renderRegion', render_region,
            'renderEnvironmentName', render_environment_name,
            'dockerContext', docker_context,
            'dockerfilePath', dockerfile_path
          ))
   WHERE render_service_type IS NOT NULL
      OR render_instance_type IS NOT NULL
      OR render_region IS NOT NULL
      OR render_environment_name IS NOT NULL
      OR docker_context IS NOT NULL
      OR dockerfile_path IS NOT NULL;
EXCEPTION
  WHEN undefined_column THEN NULL;
END $$;

DROP INDEX IF EXISTS env_provisioning.idx_project_deployment_targets_render_service_type;
DROP INDEX IF EXISTS env_provisioning.idx_project_deployment_targets_render_environment;

ALTER TABLE env_provisioning.project_deployment_targets
  DROP CONSTRAINT IF EXISTS project_deployment_targets_render_service_type_check,
  DROP CONSTRAINT IF EXISTS project_deployment_targets_render_environment_check;

ALTER TABLE env_provisioning.project_deployment_targets
  DROP COLUMN IF EXISTS render_service_type,
  DROP COLUMN IF EXISTS render_instance_type,
  DROP COLUMN IF EXISTS render_region,
  DROP COLUMN IF EXISTS render_environment_name,
  DROP COLUMN IF EXISTS docker_context,
  DROP COLUMN IF EXISTS dockerfile_path;
