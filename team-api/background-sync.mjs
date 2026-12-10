const repository = "https://api.github.com/repos/smoothxstudios/smooth-studios-team-portal";
const workflows = ["calendar-sync.yml", "deploy-team-api.yml"];
const minute = 60_000;
const freshFor = 2 * minute, leaseFor = 10 * minute;

// A queued run without a runner can outlive newer successful imports.
// Give it three timer ticks to start, then let the serialized workflow recover.
function occupiesSyncSlot(run, now) {
  if (run.status === "completed") return false;
  if (run.status === "in_progress") {
    const lastActivity = Date.parse(run.updated_at || run.run_started_at || run.created_at);
    return now - lastActivity < 6 * 60 * minute + leaseFor;
  }
  return now - Date.parse(run.created_at) < 15 * minute;
}

async function recentWorkIsActive(send, headers, workflow, now) {
  const response = await send(`${repository}/actions/workflows/${workflow}/runs?branch=main&per_page=20`,
    { headers, redirect: "manual", signal: AbortSignal.timeout(10_000) });
  if (!response.ok) {
    if (response.body) await response.body.cancel();
    throw new Error("Workflow status unavailable.");
  }
  const data = await response.json();
  if (!Array.isArray(data.workflow_runs)) throw new Error("Invalid workflow response.");
  return data.workflow_runs.some(run => occupiesSyncSlot(run, now));
}

// Cloudflare's existing five-minute trigger avoids relying on delayed GitHub
// scheduled starts. All writes still run through the serialized sync workflow.
export async function requestBackgroundSync(env, send = fetch, now = Date.now()) {
  if (!env.DASHBOARD_SYNC_TOKEN) return { status: "disabled" };
  const state = await env.DB.prepare("SELECT synced_at FROM team_state WHERE id = 1").first();
  const syncedAt = Date.parse(state?.synced_at) || 0;
  if (syncedAt && now - syncedAt < freshFor) return { status: "fresh" };
  const claim = await env.DB.prepare(`UPDATE dashboard_sync_requests SET requested_at = ?, lease_until = ?, result = 'checking'
    WHERE id = 1 AND requested_at <= ? AND (lease_until <= ? OR requested_at < ?)`)
    .bind(now, now + leaseFor, now - freshFor, now, syncedAt).run();
  if (!claim.meta.changes) return { status: "pending" };
  // Workerd supports manual redirects; never forward the bearer token to another host.
  const headers = { authorization: `Bearer ${env.DASHBOARD_SYNC_TOKEN}`, accept: "application/vnd.github+json", "user-agent": "Smooth-Studios-Sync", "x-github-api-version": "2022-11-28" };
  let status = "check_failed", leaseUntil = now + leaseFor;
  try {
    const active = await Promise.all(workflows.map(workflow => recentWorkIsActive(send, headers, workflow, now)));
    if (active.some(Boolean)) {
      status = "running";
      leaseUntil = now + 5 * minute;
    } else {
      status = "unknown";
      const dispatched = await send(`${repository}/actions/workflows/calendar-sync.yml/dispatches`, {
        method: "POST", headers: { ...headers, "content-type": "application/json" }, redirect: "manual",
        body: JSON.stringify({ ref: "main", inputs: { trigger: "studio-timer" } }), signal: AbortSignal.timeout(10_000),
      });
      status = dispatched.ok ? "requested" : "dispatch_failed";
      if (dispatched.body) await dispatched.body.cancel();
    }
  } catch { /* A lost response may have accepted the dispatch: keep the lease. */ }
  if (["check_failed", "dispatch_failed"].includes(status)) leaseUntil = now + 5 * minute;
  await env.DB.prepare("UPDATE dashboard_sync_requests SET result = ?, lease_until = ? WHERE id = 1 AND requested_at = ?")
    .bind(status, leaseUntil, now).run();
  return { status };
}
