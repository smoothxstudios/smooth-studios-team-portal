"use client";

import { useEffect, useState } from "react";
import { CloudUpload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { vaultUploadUrl } from "@/lib/vault-upload.mjs";

export function VaultUploadLink({ appointmentId, start, label }: {
  appointmentId: string; start: string; label?: string;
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

  if (!target || target.id !== appointmentId || target.start !== start) return null;
  return <Button asChild variant="secondary" className="my-1 min-h-11 w-full">
    <a href={target.url} target="_blank" rel="noopener noreferrer">
      <CloudUpload size={18} aria-hidden="true" />
      <span className="truncate">{target.url.includes("#upload=") ? "Upload Content" : "Open Content Vault"}{label && " · " + label}</span>
    </a>
  </Button>;
}
