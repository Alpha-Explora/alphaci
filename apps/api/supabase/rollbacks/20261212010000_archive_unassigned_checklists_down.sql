ALTER TABLE projects.qa_checklists
  DROP CONSTRAINT IF EXISTS qa_checklists_live_owner_chk;

CREATE TABLE IF NOT EXISTS projects.qa_checklist_projects (
  checklist_id UUID NOT NULL REFERENCES projects.qa_checklists(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES projects.provisioned_projects(id) ON DELETE CASCADE,
  shared_by UUID NULL,
  shared_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT qa_checklist_projects_pkey PRIMARY KEY (checklist_id, project_id)
);

CREATE INDEX IF NOT EXISTS idx_qa_checklist_projects_project
  ON projects.qa_checklist_projects (project_id);

ALTER TABLE projects.qa_checklist_projects ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON projects.qa_checklist_projects FROM anon, authenticated;
