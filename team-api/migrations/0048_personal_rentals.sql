CREATE TABLE personal_rentals (
  id TEXT PRIMARY KEY NOT NULL,
  employee_id TEXT NOT NULL,
  start TEXT NOT NULL,
  end TEXT NOT NULL,
  price_cents INTEGER NOT NULL CHECK (price_cents > 0),
  status TEXT NOT NULL CHECK (status IN ('pending','approved','declined','withdrawn')),
  appointment_id TEXT UNIQUE
);
CREATE INDEX personal_rentals_dates ON personal_rentals(end, start);
