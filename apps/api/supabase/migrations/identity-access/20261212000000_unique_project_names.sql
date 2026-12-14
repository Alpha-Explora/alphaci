-- Migration: 20261212000000_unique_project_names
--
-- Purpose: a Project name is unique per team, and the database now holds the
-- rule (issue #133).
--
-- The API already refused a duplicate name when the caller chose it, under an
-- advisory lock. The legacy provisioning paths named the new Project after a
-- service or repository without that check, so a team can hold two live
-- Projects with the same name. Those paths now require a name, and this
-- migration clears the duplicates they left so the index can be built.
--
-- Renaming: within a team, live Projects (status <> 'archived') whose trimmed
-- names match case-insensitively are ordered by created_at, then id. The
-- oldest keeps its name. Each later one becomes "Name (2)", "Name (3)" and so
-- on, skipping any suffix another live Project already uses, and trimmed so
-- the result stays within the 80 characters the API accepts.
--
-- Audit: each rename is written to hierarchy.delivery_project_renames. This
-- migration may not touch the audit schema (it belongs to platform-ops), so
-- the API publishes every row it has not published yet as a
-- hierarchy.delivery_project.updated audit event when it starts, with the old
-- and new name, and stamps audited_at.
--
-- Archived Projects keep their names. Reopening one whose name is now taken
-- already fails with PROJECT_NAME_TAKEN.
--
-- Idempotent: a re-run finds no duplicates and records no renames; the table
-- and the index are created only if missing.

CREATE TABLE IF NOT EXISTS hierarchy.delivery_project_renames (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_project_id UUID        NOT NULL REFERENCES hierarchy.delivery_projects(id) ON DELETE CASCADE,
  group_id            UUID        NOT NULL,
  previous_name       TEXT        NOT NULL,
  name                TEXT        NOT NULL,
  reason              TEXT        NOT NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  audited_at          TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_hierarchy_delivery_project_renames_unaudited
  ON hierarchy.delivery_project_renames (created_at)
  WHERE audited_at IS NULL;

ALTER TABLE hierarchy.delivery_project_renames ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  duplicate RECORD;
  base_name TEXT;
  candidate TEXT;
  suffix_number INTEGER;
  suffix TEXT;
BEGIN
  FOR duplicate IN
    SELECT id, group_id, name
    FROM (
      SELECT
        id,
        group_id,
        name,
        row_number() OVER (
          PARTITION BY group_id, lower(btrim(name))
          ORDER BY created_at, id
        ) AS position
      FROM hierarchy.delivery_projects
      WHERE status <> 'archived'
    ) ranked
    WHERE position > 1
    ORDER BY group_id, lower(btrim(name)), position
  LOOP
    base_name := btrim(duplicate.name);
    suffix_number := 2;
    LOOP
      suffix := ' (' || suffix_number || ')';
      candidate := left(base_name, 80 - length(suffix)) || suffix;
      EXIT WHEN NOT EXISTS (
        SELECT 1
        FROM hierarchy.delivery_projects other
        WHERE other.group_id = duplicate.group_id
          AND other.status <> 'archived'
          AND other.id <> duplicate.id
          AND lower(btrim(other.name)) = lower(candidate)
      );
      suffix_number := suffix_number + 1;
    END LOOP;

    UPDATE hierarchy.delivery_projects
    SET name = candidate,
        updated_at = NOW()
    WHERE id = duplicate.id;

    INSERT INTO hierarchy.delivery_project_renames (
      delivery_project_id,
      group_id,
      previous_name,
      name,
      reason
    )
    VALUES (
      duplicate.id,
      duplicate.group_id,
      duplicate.name,
      candidate,
      'duplicate_project_name'
    );
  END LOOP;
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_hierarchy_delivery_projects_live_name
  ON hierarchy.delivery_projects (group_id, lower(btrim(name)))
  WHERE status <> 'archived';
