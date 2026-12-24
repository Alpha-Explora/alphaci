-- Migration: 20261225000000_project_board
--
-- Purpose: the Project board. A Project may name its own columns, each inside
-- one of four stages, and every story keeps its column and its assignee.
--
-- A story's stage is never stored here. It is read from its Progress and its
-- latest QA result, so the board cannot disagree with the requirements. A
-- Project with no rows in project_board_columns shows the default columns.
--
-- Cross-context note: delivery_project_id and assignee_id are plain UUIDs with
-- no foreign key, like the other QA tables (scripts/check-schema-ownership.cjs).
-- Project deletion removes the columns through DELIVERY_PROJECT_DATA_CLEANUP;
-- a card goes with its story.
-- Additive and idempotent.
CREATE TABLE IF NOT EXISTS projects.project_board_columns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_project_id UUID NOT NULL,
  stage TEXT NOT NULL
    CONSTRAINT project_board_columns_stage_chk
      CHECK (stage IN ('todo', 'in_progress', 'in_qa', 'done')),
  name TEXT NOT NULL
    CONSTRAINT project_board_columns_name_chk CHECK (char_length(btrim(name)) BETWEEN 1 AND 40),
  color TEXT NOT NULL
    CONSTRAINT project_board_columns_color_chk
      CHECK (color IN ('neutral', 'blue', 'amber', 'green', 'red', 'violet', 'teal', 'rust')),
  "position" INTEGER NOT NULL
    CONSTRAINT project_board_columns_position_chk CHECK ("position" >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_project_board_columns_project
  ON projects.project_board_columns (delivery_project_id, "position");

CREATE TABLE IF NOT EXISTS projects.project_board_cards (
  item_id UUID PRIMARY KEY REFERENCES projects.qa_checklist_items(id) ON DELETE CASCADE,
  column_id UUID NULL REFERENCES projects.project_board_columns(id) ON DELETE SET NULL,
  assignee_id UUID NULL,
  assignee_login TEXT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_project_board_cards_column
  ON projects.project_board_cards (column_id);

ALTER TABLE projects.project_board_columns ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects.project_board_cards ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON projects.project_board_columns FROM anon, authenticated;
REVOKE ALL ON projects.project_board_cards FROM anon, authenticated;
