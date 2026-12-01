"use client";
import { Building2, Camera } from "lucide-react";
import { BookingTypeBadge } from "@/components/booking-type-badge";

export type BookingTypeSelection = "all" | "rental" | "photoshoot";

export function BookingTypeFilter({ value, onChange, compact = false }: { value: BookingTypeSelection; onChange: (value: BookingTypeSelection) => void; compact?: boolean }) {
  return <div className={`booking-type-key booking-type-filter${compact ? " is-compact" : ""}`} role="group" aria-label="Filter booking type">
    <button type="button" aria-pressed={value === "all"} aria-label="All bookings" onClick={() => onChange("all")}>{compact ? "All" : "All bookings"}</button>
    {(["rental", "photoshoot"] as const).map(type => <button key={type} type="button" className={`booking-type-${type}`} aria-label={type === "rental" ? "Studio Rental" : "Photoshoot Package"} aria-pressed={value === type} onClick={() => onChange(value === type ? "all" : type)}>
      {compact ? <>{type === "rental" ? <Building2 size={16} aria-hidden="true" /> : <Camera size={16} aria-hidden="true" />}<span>{type === "rental" ? "Rentals" : "Photoshoots"}</span></> : <BookingTypeBadge booking={{ title: type === "rental" ? "Studio Rental" : "Photoshoot Package" }} />}
    </button>)}
  </div>;
}
