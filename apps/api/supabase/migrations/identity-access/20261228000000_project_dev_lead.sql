-- Migration: 20261228000000_project_dev_lead
--
-- Purpose: the dev lead of a Project. The role belongs to one Project and
-- only an active Developer of that Project can hold it. The person keeps the
-- global app_role 'member' and stays in the developers team on GitHub.
--
-- A Project has at most one dev lead (partial unique index). Leaving the
-- Project, or becoming QA in it, gives the role up: the check constraint
-- refuses a dev lead who is not an active Developer.
--
-- Idempotent and cold-replay valid: depends only on
-- 20261008020000_delivery_project_members.sql.

ALTER TABLE hierarchy.delivery_project_members
  ADD COLUMN IF NOT EXISTS is_dev_lead BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE hierarchy.delivery_project_members
  DROP CONSTRAINT IF EXISTS delivery_project_members_dev_lead_check;

ALTER TABLE hierarchy.delivery_project_members
  ADD CONSTRAINT delivery_project_members_dev_lead_check
  CHECK (NOT is_dev_lead OR (member_kind = 'developer' AND status = 'active'));

CREATE UNIQUE INDEX IF NOT EXISTS uq_delivery_project_members_dev_lead
  ON hierarchy.delivery_project_members (delivery_project_id)
  WHERE is_dev_lead;
