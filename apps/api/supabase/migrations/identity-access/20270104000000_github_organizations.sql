-- Migration: 20270104000000_github_organizations
--
-- Purpose: the GitHub organizations an admin approved for this AlphaCI
-- instance. One row is the main organization, which GITHUB_ENFORCED_ORG names.
-- github_id identifies an organization, because its login can change. Only the
-- main organization may wait for its github_id, so later tables can refer to it
-- before GitHub has answered.
--
-- Additive and idempotent.
CREATE TABLE IF NOT EXISTS orgs.github_organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  github_id BIGINT NULL,
  login TEXT NOT NULL,
  installation_id BIGINT NULL,
  access TEXT NOT NULL DEFAULT 'unchecked'
    CONSTRAINT github_organizations_access_chk CHECK (
      access IN (
        'ready', 'selected_repositories', 'suspended', 'not_installed', 'unchecked'
      )
    ),
  is_main BOOLEAN NOT NULL DEFAULT FALSE,
  added_by UUID NULL,
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  checked_at TIMESTAMPTZ NULL,
  CONSTRAINT github_organizations_known_chk CHECK (is_main OR github_id IS NOT NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_github_organizations_github_id
  ON orgs.github_organizations (github_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_github_organizations_login
  ON orgs.github_organizations (LOWER(login));

CREATE UNIQUE INDEX IF NOT EXISTS uq_github_organizations_main
  ON orgs.github_organizations (is_main)
  WHERE is_main;

ALTER TABLE orgs.github_organizations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON orgs.github_organizations FROM anon, authenticated;
