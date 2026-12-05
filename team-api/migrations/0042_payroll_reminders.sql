CREATE TABLE payroll_reminder_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0,1)),
  anchor TEXT,
  lead INTEGER NOT NULL DEFAULT 4 CHECK (lead IN (1,2,4)),
  revision INTEGER NOT NULL DEFAULT 0
);
INSERT INTO payroll_reminder_settings(id) VALUES (1);

CREATE TABLE payroll_reminder_receipts (
  nominal TEXT PRIMARY KEY NOT NULL,
  payload TEXT NOT NULL,
  due_at INTEGER NOT NULL
);
CREATE TRIGGER payroll_reminder_queue AFTER INSERT ON payroll_reminder_receipts
BEGIN
  INSERT INTO team_notification_events(id,user_id,kind,payload,due_at)
  VALUES ('payroll_reminder_' || NEW.nominal,'owner','notice',NEW.payload,NEW.due_at);
END;
