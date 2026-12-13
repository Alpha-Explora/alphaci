UPDATE projects.qa_run_items SET status = 'failed' WHERE status = 'returned_to_dev';
UPDATE projects.qa_run_items SET status = 'pending' WHERE status = 'in_progress';

UPDATE projects.qa_run_item_events
   SET from_status = CASE from_status
                       WHEN 'returned_to_dev' THEN 'failed'
                       WHEN 'in_progress' THEN 'pending'
                       ELSE from_status
                     END,
       to_status = CASE to_status
                     WHEN 'returned_to_dev' THEN 'failed'
                     WHEN 'in_progress' THEN 'pending'
                     ELSE to_status
                   END
 WHERE from_status IN ('returned_to_dev', 'in_progress')
    OR to_status IN ('returned_to_dev', 'in_progress');

ALTER TABLE projects.qa_run_items
  DROP CONSTRAINT IF EXISTS qa_run_items_status_chk,
  DROP CONSTRAINT IF EXISTS qa_run_items_severity_required_chk,
  DROP CONSTRAINT IF EXISTS qa_run_items_verifier_presence_chk;

ALTER TABLE projects.qa_run_items
  ADD CONSTRAINT qa_run_items_status_chk
    CHECK (status IN ('pending', 'passed', 'failed', 'blocked')),
  ADD CONSTRAINT qa_run_items_severity_required_chk
    CHECK (status <> 'failed' OR defect_severity IS NOT NULL),
  ADD CONSTRAINT qa_run_items_verifier_presence_chk
    CHECK ((status = 'pending') = (verified_by IS NULL));

ALTER TABLE projects.qa_run_item_events
  DROP CONSTRAINT IF EXISTS qa_run_item_events_from_status_chk,
  DROP CONSTRAINT IF EXISTS qa_run_item_events_to_status_chk;

ALTER TABLE projects.qa_run_item_events
  ADD CONSTRAINT qa_run_item_events_from_status_chk
    CHECK (from_status IN ('pending', 'passed', 'failed', 'blocked')),
  ADD CONSTRAINT qa_run_item_events_to_status_chk
    CHECK (to_status IN ('pending', 'passed', 'failed', 'blocked'));
