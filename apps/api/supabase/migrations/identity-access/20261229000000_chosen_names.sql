-- Migration: 20261229000000_chosen_names
--
-- Purpose: a person's own name in AlphaCI. display_name stays the name every
-- reader shows. provider_name keeps the name GitHub or Google sent at the last
-- sign-in, and chosen_name the one the person typed, which wins over it.
--
-- Idempotent and cold-replay valid: depends only on
-- 20260606_domain_schema_bootstrap.sql.

ALTER TABLE identity.app_users
  ADD COLUMN IF NOT EXISTS chosen_name TEXT,
  ADD COLUMN IF NOT EXISTS provider_name TEXT;

ALTER TABLE identity.app_users
  DROP CONSTRAINT IF EXISTS app_users_chosen_name_check;

ALTER TABLE identity.app_users
  ADD CONSTRAINT app_users_chosen_name_check
  CHECK (chosen_name IS NULL OR char_length(chosen_name) BETWEEN 1 AND 60);

UPDATE identity.app_users
SET provider_name = display_name
WHERE provider_name IS NULL AND chosen_name IS NULL;
