-- Migration: 20261227000000_connected_repositories
--
-- Purpose: a repository can join a Project before AlphaCI sets up its pipeline.
-- Such a row has the status 'connected', and an empty workflow_path and
-- template_id until the pipeline is set up.
--
-- Idempotent: re-running re-creates the same check. No row changes.

ALTER TABLE projects.provisioned_projects
  DROP CONSTRAINT IF EXISTS provisioned_projects_status_check;
ALTER TABLE projects.provisioned_projects
  ADD CONSTRAINT provisioned_projects_status_check
  CHECK (status IN ('connected', 'provisioning', 'provisioned', 'failed', 'orphaned'));
