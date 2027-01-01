-- Rollback for 20270102000000_story_images.sql.
--
-- Deploy the earlier backend first. This fails while any image exists, because
-- dropping the table loses which file belongs to which story.
BEGIN;

DO $$
BEGIN
  IF to_regclass('projects.story_images') IS NULL THEN
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM projects.story_images) THEN
    RAISE EXCEPTION
      'Refusing to drop projects.story_images: stories still have images. Remove them first.';
  END IF;
END
$$;

DROP TABLE IF EXISTS projects.story_images;

COMMIT;
