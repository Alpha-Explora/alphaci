-- Migration: 20261228010000_notification_switch
--
-- Purpose: an admin turns notifications on or off for everyone, without a
-- deployment. The table holds one row at most. No row means on, so an existing
-- deployment keeps its notifications until an admin turns them off.
--
-- Cross-context note: updated_by is a plain UUID with no foreign key, like the
-- other tables that name a person of another context.
-- Additive and idempotent.
CREATE TABLE IF NOT EXISTS notifications.notification_switch (
  id BOOLEAN PRIMARY KEY DEFAULT TRUE
    CONSTRAINT notification_switch_single_row_chk CHECK (id),
  enabled BOOLEAN NOT NULL,
  updated_by UUID NULL,
  updated_by_login TEXT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE notifications.notification_switch ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON notifications.notification_switch FROM anon, authenticated;
