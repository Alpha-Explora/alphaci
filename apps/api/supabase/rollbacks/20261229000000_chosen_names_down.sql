-- Rollback: 20261229000000_chosen_names
-- Forgets the names people chose. Everyone shows the name of their account.
BEGIN;
UPDATE identity.app_users
SET display_name = COALESCE(provider_name, login)
WHERE chosen_name IS NOT NULL;
ALTER TABLE identity.app_users
  DROP CONSTRAINT IF EXISTS app_users_chosen_name_check;
ALTER TABLE identity.app_users
  DROP COLUMN IF EXISTS chosen_name,
  DROP COLUMN IF EXISTS provider_name;
COMMIT;
