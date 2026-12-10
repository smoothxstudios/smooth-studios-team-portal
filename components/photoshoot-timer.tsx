"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

export function PhotoshootTimer({ storageKey, durationMs }: { storageKey: string; durationMs: number }) {
  const [deadline, setDeadline] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now);
  const [ready, setReady] = useState(false);
  const [storageFailed, setStorageFailed] = useState(false);

  useEffect(() => {
    function restore() {
      try {
        const saved = Number(window.localStorage.getItem(storageKey));
        setDeadline(Number.isSafeInteger(saved) && saved > 0 ? saved : null);
      } catch { setStorageFailed(true); }
      setNow(Date.now());
      setReady(true);
    }
    function otherTab(event: StorageEvent) {
      if (event.key === storageKey || event.key === null) restore();
    }
    restore();
    window.addEventListener("storage", otherTab);
    return () => window.removeEventListener("storage", otherTab);
  }, [storageKey]);

  const remaining = Math.max(0, Math.ceil((deadline === null ? durationMs : deadline - now) / 1000));
  const running = deadline !== null && remaining > 0;
  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(Date.now());
    const interval = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("pageshow", tick);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("pageshow", tick);
    };
  }, [running]);

  function toggle() {
    const timestamp = Date.now();
    const next = deadline === null ? timestamp + durationMs : null;
    setNow(timestamp);
    setDeadline(next);
    try {
      if (next === null) window.localStorage.removeItem(storageKey);
      else window.localStorage.setItem(storageKey, String(next));
      setStorageFailed(false);
    } catch { setStorageFailed(true); }
  }

  return <section aria-label="Photoshoot timer">
    <div className="appointment-section-heading">
      <h3>Photoshoot timer</h3>
      <strong className="photoshoot-time" role="timer" aria-label="Time remaining">{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}</strong>
    </div>
    <p className="schedule-small" role="status">{!ready ? "Loading timer…" : deadline === null ? `${Math.round(durationMs / 60000)}-minute session` : running ? "Counting down on this device" : "Time’s up"}</p>
    {storageFailed && <p className="schedule-small">Keep this appointment open to keep your timer.</p>}
    <Button type="button" variant={deadline === null ? "default" : "outline"} disabled={!ready} onClick={toggle}>
      {deadline === null ? "Start timer" : "Reset timer"}
    </Button>
  </section>;
}
