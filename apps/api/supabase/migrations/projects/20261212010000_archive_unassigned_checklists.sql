UPDATE projects.qa_checklists
   SET archived_at = NOW(),
       updated_at = NOW()
 WHERE archived_at IS NULL
   AND delivery_project_id IS NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'projects.qa_checklists'::regclass
      AND conname = 'qa_checklists_live_owner_chk'
  ) THEN
    ALTER TABLE projects.qa_checklists
      ADD CONSTRAINT qa_checklists_live_owner_chk
      CHECK (archived_at IS NOT NULL OR delivery_project_id IS NOT NULL);
  END IF;
END $$;

DROP TABLE IF EXISTS projects.qa_checklist_projects;
