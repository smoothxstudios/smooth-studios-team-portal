"use client";

import { useEffect, useState } from "react";
import { CloudUpload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { canUploadContent, vaultUploadUrl } from "@/lib/vault-upload.mjs";

type UploadBooking = Parameters<typeof canUploadContent>[0];

export function AppointmentUpload({ booking, now, label, compact = false }: {
  booking: UploadBooking; now: number; label?: string; compact?: boolean;
}) {
  if (!booking?.id || !canUploadContent(booking, now)) return null;
  return <VaultUploadLink appointmentId={booking.id} start={booking.start} label={label} compact={compact} />;
}

export function VaultUploadLink({ appointmentId, start, label, compact = false }: {
  appointmentId: string; start: string; label?: string; compact?: boolean;
}) {
  const [target, setTarget] = useState<{ id: string; start: string; url: string } | null>(null);
  useEffect(() => {
    let active = true;
    vaultUploadUrl(appointmentId, start).then(url => {
      if (active) setTarget({ id: appointmentId, start, url });
    }).catch(() => {
      if (active) setTarget({ id: appointmentId, start, url: "https://content.smoothstudios.co/" });
    });
    return () => { active = false; };
  }, [appointmentId, start]);

  const style = compact ? "vault-upload-compact" : "my-1 min-h-11 w-full";
  if (!target || target.id !== appointmentId || target.start !== start) {
    return <Button disabled aria-busy="true" className={style} variant={compact ? "ghost" : "secondary"}>
      <CloudUpload size={18} aria-hidden="true" />Upload Content
    </Button>;
  }
  const title = target.url.includes("#upload=") ? "Upload Content" : "Open Content Vault";
  return <Button asChild variant={compact ? "ghost" : "secondary"} className={style}>
    <a aria-label={label ? title + " · " + label : title} title={title} href={target.url} target="_blank" rel="noopener noreferrer">
      <CloudUpload size={18} aria-hidden="true" />
      <span className="truncate">{title}{!compact && label && " · " + label}</span>
    </a>
  </Button>;
}
