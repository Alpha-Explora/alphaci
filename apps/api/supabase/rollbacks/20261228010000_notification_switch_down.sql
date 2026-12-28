-- Rollback: 20261228010000_notification_switch
-- Forgets the admin switch. NOTIFICATIONS_ENABLED alone decides again.
BEGIN;
DROP TABLE IF EXISTS notifications.notification_switch;
COMMIT;
