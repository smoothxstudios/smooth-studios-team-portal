ALTER TABLE payroll_rental_earnings ADD COLUMN pay_rate_missing INTEGER NOT NULL DEFAULT 0 CHECK (pay_rate_missing IN (0, 1));
