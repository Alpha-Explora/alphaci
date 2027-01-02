-- Rollback: 20270105000000_instances
-- Forgets the watched instances and their down times. The instances themselves
-- are not touched.
BEGIN;
DROP TABLE IF EXISTS platform.instance_outages;
DROP TABLE IF EXISTS platform.instances;
COMMIT;
