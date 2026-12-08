ALTER TABLE team_state ADD COLUMN studio_busy TEXT;
CREATE TABLE rental_work_requests (
  appointment_id TEXT NOT NULL,
  employee_id TEXT NOT NULL,
  start TEXT NOT NULL,
  end TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'declined', 'closed')),
  PRIMARY KEY (appointment_id, employee_id)
);
