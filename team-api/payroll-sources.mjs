// Calendar commits before earnings. During that window (or if the earnings
// refresh fails), a deleted or moved appointment must already be ineligible.
// Before the first successful calendar import, keep legacy ledger behavior.
export const currentPayrollSources = `(
  SELECT p.* FROM payroll_sources p
  WHERE p.kind != 'rental'
     OR (SELECT synced_at FROM team_state WHERE id = 1) IS NULL
     OR EXISTS (
       SELECT 1 FROM team_appointments a
       WHERE a.generation = (SELECT generation FROM team_state WHERE id = 1)
         AND a.id = p.id AND julianday(json_extract(a.data, '$.end')) = julianday(p.earned_at)
     )
)`;
