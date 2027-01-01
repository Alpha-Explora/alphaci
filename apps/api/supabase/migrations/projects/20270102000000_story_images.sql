-- Migration: 20270102000000_story_images
--
-- Purpose: images on a story of the Board, for example a mockup. One row per
-- image. The bytes go to the storage QA screenshots already use: the private
-- `qa-attachments` bucket, or projects.qa_attachment_objects when self-hosted.
--
-- An image goes with its story. The backend removes the bytes, and the sweep of
-- orphaned bytes reads this table, so apply this BEFORE the backend deploys.
--
-- Cross-context note: created_by is a plain UUID with no foreign key, like the
-- other QA tables (scripts/check-schema-ownership.cjs).
-- Additive and idempotent.
CREATE TABLE IF NOT EXISTS projects.story_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id UUID NOT NULL REFERENCES projects.qa_checklist_items(id) ON DELETE CASCADE,
  -- stories/<item_id>/<id>.<ext>
  storage_path TEXT NOT NULL
    CONSTRAINT story_images_storage_path_uq UNIQUE,
  content_type TEXT NOT NULL
    CONSTRAINT story_images_content_type_chk
      CHECK (content_type IN ('image/png', 'image/jpeg', 'image/webp')),
  byte_size INTEGER NOT NULL
    CONSTRAINT story_images_byte_size_chk
      CHECK (byte_size > 0 AND byte_size <= 3145728),
  width INTEGER NOT NULL
    CONSTRAINT story_images_width_chk CHECK (width BETWEEN 1 AND 8000),
  height INTEGER NOT NULL
    CONSTRAINT story_images_height_chk CHECK (height BETWEEN 1 AND 8000),
  created_by UUID NULL,
  created_by_login TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_story_images_item
  ON projects.story_images (item_id, created_at);

ALTER TABLE projects.story_images ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON projects.story_images FROM anon, authenticated;
