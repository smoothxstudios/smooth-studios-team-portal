CREATE TABLE appointment_rate_corrections (
  employee_id TEXT NOT NULL,
  rental_id TEXT NOT NULL,
  compensation TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (employee_id, rental_id)
);
