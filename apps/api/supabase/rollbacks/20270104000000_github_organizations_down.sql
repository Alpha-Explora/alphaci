-- Rollback: 20270104000000_github_organizations
-- Forgets the approved organizations. GITHUB_ENFORCED_ORG alone decides again.
BEGIN;
DROP TABLE IF EXISTS orgs.github_organizations;
COMMIT;
