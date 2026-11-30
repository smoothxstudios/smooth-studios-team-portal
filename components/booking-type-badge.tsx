import { Building2, Camera, CalendarDays } from "lucide-react";
import { bookingType } from "@/lib/booking-type.mjs";

type Booking = { title: string; categoryId?: string };

/** Keep type distinct from acceptance status and employee colors. */
export function BookingTypeBadge({ booking, iconOnly = false }: { booking: Booking; iconOnly?: boolean }) {
  const type = bookingType(booking);
  const Icon = type.id === "rental" ? Building2 : type.id === "photoshoot" ? Camera : CalendarDays;
  return <span className={`booking-type-${iconOnly ? "mark" : "badge"} booking-type-${type.id}`} title={type.label}>
    <Icon size={16} aria-hidden="true" />
    <span className={iconOnly ? "sr-only" : undefined}>{type.label}</span>
  </span>;
}
