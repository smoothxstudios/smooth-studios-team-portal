"use client";
import { BookingTypeBadge } from "@/components/booking-type-badge";

export type BookingTypeSelection = "all" | "rental" | "photoshoot";

export function BookingTypeFilter({ value, onChange }: { value: BookingTypeSelection; onChange: (value: BookingTypeSelection) => void }) {
  return <div className="booking-type-key booking-type-filter" role="group" aria-label="Filter booking type">
    <button type="button" aria-pressed={value === "all"} onClick={() => onChange("all")}>All bookings</button>
    {(["rental", "photoshoot"] as const).map(type => <button key={type} type="button" className={`booking-type-${type}`} aria-pressed={value === type} onClick={() => onChange(value === type ? "all" : type)}>
      <BookingTypeBadge booking={{ title: type === "rental" ? "Studio Rental" : "Photoshoot Package" }} />
    </button>)}
  </div>;
}
