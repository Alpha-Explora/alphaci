-- Migration: 20270105000000_instances
--
-- Purpose: the AlphaCI instances a super admin watches from one page, and the
-- times each was down. A check updates one row, and a down time is one row, so
-- a check every minute adds no rows while an instance works.
--
-- Cross-context note: added_by is a plain UUID with no foreign key, like the
-- other tables that name a person of another context.
-- Additive and idempotent.
CREATE TABLE IF NOT EXISTS platform.instances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL
    CONSTRAINT instances_name_chk CHECK (char_length(name) BETWEEN 1 AND 60),
  url TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'unchecked'
    CONSTRAINT instances_state_chk CHECK (
      state IN ('unchecked', 'working', 'problem', 'not_answering')
    ),
  failures INTEGER NOT NULL DEFAULT 0,
  failing_since TIMESTAMPTZ NULL,
  checked_at TIMESTAMPTZ NULL,
  answered_at TIMESTAMPTZ NULL,
  running_since TIMESTAMPTZ NULL,
  version TEXT NULL,
  added_by UUID NULL,
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_instances_url
  ON platform.instances (LOWER(url));

CREATE TABLE IF NOT EXISTS platform.instance_outages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  instance_id UUID NOT NULL
    REFERENCES platform.instances (id) ON DELETE CASCADE,
  state TEXT NOT NULL
    CONSTRAINT instance_outages_state_chk CHECK (
      state IN ('problem', 'not_answering')
    ),
  started_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_instance_outages_open
  ON platform.instance_outages (instance_id)
  WHERE ended_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_instance_outages_instance
  ON platform.instance_outages (instance_id, started_at DESC);

ALTER TABLE platform.instances ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.instance_outages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON platform.instances FROM anon, authenticated;
REVOKE ALL ON platform.instance_outages FROM anon, authenticated;
