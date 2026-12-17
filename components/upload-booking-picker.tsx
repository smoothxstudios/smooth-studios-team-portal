"use client";

import { useEffect, useState } from "react";
import { ChevronDown, CloudUpload } from "lucide-react";
import { teamRequest, type TeamAppointment } from "@/lib/team-api";
import { useClock } from "@/lib/use-clock";
import { canUploadContent } from "@/lib/vault-upload.mjs";
import { studioLocal } from "@/lib/team-schedule.mjs";
import { formatTime } from "@/lib/dashboard-presentation";
import { VaultUploadLink } from "@/components/vault-upload-link";
import { Button } from "@/components/ui/button";

type Booking = Pick<TeamAppointment, "id" | "title" | "customer" | "start" | "end"> & { studioRoom?: string };

export function UploadBookingPicker({ token }: { token: string }) {
  const now = useClock();
  const today = studioLocal(now).slice(0, 10);
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState(() => studioLocal(Date.now()).slice(0, 10));
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  const refresh = open && day === today ? now : 0;
  useEffect(() => {
    if (!open || !day || day > today) return;
    let active = true;
    teamRequest<{ appointments: Booking[] }>(token, "/content-appointments?day=" + encodeURIComponent(day))
      .then(({ appointments }) => { if (active) { setBookings(appointments.filter(item => canUploadContent(item, Date.now(), true))); setFailed(false); } })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [open, day, token, retry, refresh, today]);

  return <details className="panel upload-bookings" onToggle={event => {
    setOpen(event.currentTarget.open);
    setBookings(null);
    setFailed(false);
  }}>
    <summary><CloudUpload size={18} /> Upload Content <ChevronDown size={16} /></summary>
    <div>
      <label>Appointment date<input type="date" max={today} value={day} onChange={event => {
        setDay(event.target.value); setBookings(null); setFailed(false);
      }} /></label>
      <p className="schedule-small">Choose a live or past appointment for anyone on the team.</p>
      {!day ? null : day > today ? <p role="status">Uploads open when the appointment starts.</p> : failed ? <Button variant="outline" onClick={() => {
        setFailed(false); setRetry(value => value + 1);
      }}>Retry loading bookings</Button> : !bookings ? <p role="status">Checking bookings…</p> :
        bookings.length ? bookings.map(item => <div key={item.id} className="upload-booking">
          <div><strong>{item.customer || item.title}</strong>
            <p className="schedule-small">{[formatTime(item.start), item.customer && item.title,
              ["A", "B"].includes(item.studioRoom ?? "") && "Studio " + item.studioRoom].filter(Boolean).join(" · ")}</p>
          </div>
          <VaultUploadLink compact appointmentId={item.id} start={item.start} label={`${item.customer || item.title} at ${formatTime(item.start)}`} />
        </div>) : <p role="status">No appointments have started on this date.</p>}
    </div>
  </details>;
}
