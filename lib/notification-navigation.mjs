const destinations = {
  alerts: "#alerts", settings: "#settings", scheduling: "#scheduling",
  creative: "#creative-work", availability: "#availability", payouts: "#payouts", quiz: "#daily-quiz",
};

// Use the same destination names for service-worker taps and direct links.
const notificationViews = new Map(Object.entries(destinations).map(([target, hash]) =>
  [hash, target === "quiz" ? "overview" : target]));

export function isNotificationHash(hash) {
  return notificationViews.has(hash);
}

/** @returns {import("./dashboard-presentation").ViewKey | undefined} */
export function dashboardViewForHash(hash, isOwner) {
  if (hash === "#guidelines" || hash === "#guidelines-questions") return "guide";
  if (isOwner && hash === "#appointments") return "rentals";
  if (isOwner && hash === "#event-planner") return "planner";
  return notificationViews.get(hash);
}

// Receive a tap even when this window already has the same hash but the user
// has since moved to another tab. Keep signed-in sessions in the current page.
// While signed out, unlock clears the destination so sign-in always opens Home.
export function attachNotificationMessages(win) {
  const serviceWorker = win.navigator.serviceWorker;
  if (!serviceWorker) return;
  const receive = event => {
    if (event.data?.type !== "smooth-notification" || !Object.hasOwn(destinations, event.data.target)) return;
    win.history.replaceState(win.history.state, "", win.location.pathname + win.location.search + destinations[event.data.target]);
    win.dispatchEvent(new win.Event("hashchange"));
    event.ports?.[0]?.postMessage({ handled: true });
  };
  serviceWorker.addEventListener("message", receive);
  return () => serviceWorker.removeEventListener("message", receive);
}
