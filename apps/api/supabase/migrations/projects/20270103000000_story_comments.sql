-- Migration: 20270103000000_story_comments
--
-- Purpose: comments on a story of the Board. A comment holds text, images or
-- both. Its images are rows of projects.story_images that name the comment, so
-- they share the storage, the limits on size and the sweep of orphaned bytes.
--
-- A comment goes with its story, and its images go with the comment. Apply this
-- BEFORE the backend deploys: the board counts comments.
--
-- Cross-context note: created_by is a plain UUID with no foreign key, like the
-- other QA tables (scripts/check-schema-ownership.cjs).
-- Additive and idempotent.
CREATE TABLE IF NOT EXISTS projects.story_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id UUID NOT NULL REFERENCES projects.qa_checklist_items(id) ON DELETE CASCADE,
  body TEXT NOT NULL
    CONSTRAINT story_comments_body_chk CHECK (char_length(body) <= 4000),
  created_by UUID NOT NULL,
  created_by_login TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_story_comments_item
  ON projects.story_comments (item_id, created_at);

ALTER TABLE projects.story_images
  ADD COLUMN IF NOT EXISTS comment_id UUID NULL
    REFERENCES projects.story_comments(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_story_images_comment
  ON projects.story_images (comment_id) WHERE comment_id IS NOT NULL;

ALTER TABLE projects.story_comments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON projects.story_comments FROM anon, authenticated;
