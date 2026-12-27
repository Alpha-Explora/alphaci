-- Rollback: 20261228000000_project_dev_lead
-- Forgets who the dev lead of each Project is. Nobody loses access.
BEGIN;
DROP INDEX IF EXISTS hierarchy.uq_delivery_project_members_dev_lead;
ALTER TABLE hierarchy.delivery_project_members
  DROP CONSTRAINT IF EXISTS delivery_project_members_dev_lead_check;
ALTER TABLE hierarchy.delivery_project_members DROP COLUMN IF EXISTS is_dev_lead;
COMMIT;
