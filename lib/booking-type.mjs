import { categorizeAppointment, isStudioRentalTitle } from "./appointment-categories.mjs";

// Display labels only: booking prices, payroll categories and staffing rules
// continue to use their existing sources. Do not infer type from client names,
// intake answers or price (a rental can mention the client's photoshoot).
export function bookingType(booking = {}) {
  const title = String(booking?.title ?? "").normalize("NFKC").replace(/\s+/g, " ").trim();
  const category = booking?.categoryId || categorizeAppointment(title).id;
  if (isStudioRentalTitle(title) || category === "studio-rentals" || /\brentals?\b/i.test(title)) {
    return { id: "rental", label: "Studio Rental" };
  }
  // Editing and video packages must not be presented as photoshoots.
  if (/\b(?:edit(?:ing)?|retouch(?:ing)?)\b/i.test(title)) return { id: "other", label: "Booking" };
  if (category === "video" || /\b(?:video|videography|podcast)\b/i.test(title)) return { id: "other", label: "Booking" };
  if (["studio-packages", "graduation", "business", "outside"].includes(category) ||
      /\b(?:photo\s*shoots?|photo(?:graphy)?\s+(?:packages?|sessions?)|photography|portraits?|headshots?)\b/i.test(title)) {
    return { id: "photoshoot", label: "Photoshoot Package" };
  }
  return { id: "other", label: "Booking" };
}


/** A specific type excludes shifts and availability; All restores every entry. */
export function matchesBookingType(booking, selection = "all") {
  return selection === "all" || Boolean(booking && bookingType(booking).id === selection);
}

export function scheduleBookingMatchesType(entry, selection = "all") {
  const booking = entry.kind === "work" ? entry.appointment ?? (entry.assignments?.some(item => item.appointmentId) ? entry : null) : null;
  return matchesBookingType(booking, selection);
}
