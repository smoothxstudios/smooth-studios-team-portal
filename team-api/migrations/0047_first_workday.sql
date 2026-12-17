-- A transition from an irregular payment can start partway through a period.
ALTER TABLE payroll_reminder_settings ADD COLUMN first_work_date TEXT;
