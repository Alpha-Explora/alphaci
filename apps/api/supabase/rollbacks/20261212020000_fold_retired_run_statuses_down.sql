ALTER TABLE projects.qa_run_items
  DROP CONSTRAINT IF EXISTS qa_run_items_status_chk,
  DROP CONSTRAINT IF EXISTS qa_run_items_severity_required_chk,
  DROP CONSTRAINT IF EXISTS qa_run_items_verifier_presence_chk;

ALTER TABLE projects.qa_run_items
  ADD CONSTRAINT qa_run_items_status_chk
    CHECK (status IN ('pending', 'in_progress', 'passed', 'failed', 'blocked', 'returned_to_dev')),
  ADD CONSTRAINT qa_run_items_severity_required_chk
    CHECK (status NOT IN ('failed', 'returned_to_dev') OR defect_severity IS NOT NULL),
  ADD CONSTRAINT qa_run_items_verifier_presence_chk
    CHECK ((status IN ('pending', 'in_progress')) = (verified_by IS NULL));

ALTER TABLE projects.qa_run_item_events
  DROP CONSTRAINT IF EXISTS qa_run_item_events_from_status_chk,
  DROP CONSTRAINT IF EXISTS qa_run_item_events_to_status_chk;

ALTER TABLE projects.qa_run_item_events
  ADD CONSTRAINT qa_run_item_events_from_status_chk
    CHECK (from_status IN ('pending', 'in_progress', 'passed', 'failed', 'blocked', 'returned_to_dev')),
  ADD CONSTRAINT qa_run_item_events_to_status_chk
    CHECK (to_status IN ('pending', 'in_progress', 'passed', 'failed', 'blocked', 'returned_to_dev'));
