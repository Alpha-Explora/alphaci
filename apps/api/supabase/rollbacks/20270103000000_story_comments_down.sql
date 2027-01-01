-- Rollback for 20270103000000_story_comments.sql.
--
-- Deploy the earlier backend first. This fails while any comment exists, because
-- dropping the table loses what people wrote.
BEGIN;

DO $$
BEGIN
  IF to_regclass('projects.story_comments') IS NULL THEN
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM projects.story_comments) THEN
    RAISE EXCEPTION
      'Refusing to drop projects.story_comments: stories still have comments. Export or remove them first.';
  END IF;
END
$$;

ALTER TABLE IF EXISTS projects.story_images DROP COLUMN IF EXISTS comment_id;
DROP TABLE IF EXISTS projects.story_comments;

COMMIT;
