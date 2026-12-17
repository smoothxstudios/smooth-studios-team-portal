"use client";

import { Check, ChevronsUpDown, Clapperboard, ExternalLink, FolderOpen, LayoutDashboard } from "lucide-react";

const apps = [
  { id: "studio", label: "Studio Dashboard", icon: LayoutDashboard, url: "https://dashboard.smoothstudios.co/" },
  { id: "production", label: "Production Dashboard", icon: Clapperboard, url: "https://smooth-studios-production.smoothxstudios.workers.dev/" },
  { id: "vault", label: "Content Vault", icon: FolderOpen, url: "https://content.smoothstudios.co/" },
] as const;

export function StudioSwitcher({ current, account, close }: {
  current: typeof apps[number]["id"]; account?: string; close?: () => void;
}) {
  const active = apps.find(app => app.id === current)!;
  return <details className="ss-switch" onKeyDown={e => {
    if (e.key === "Escape" && e.currentTarget.open) {
      e.stopPropagation();
      e.currentTarget.open = false;
      e.currentTarget.querySelector("summary")?.focus();
    }
  }}>
    <summary aria-label={active.label + " · Switch apps"}><active.icon size={18} />
      <span>{active.label}</span><ChevronsUpDown size={16} />
    </summary>
    <nav aria-label="Smooth Studios apps">
      {apps.map(app => {
        const hint = app.id === "production" && account
          ? "?from=studio&account=" + encodeURIComponent(account === "owner" ? "smooth" : account) : "";
        return app.id === current
          ? <span key={app.id} aria-current="page"><app.icon size={17}/>{app.label}<Check size={15}/></span>
          : <a key={app.id} href={app.url + hint} target="_blank" rel="noopener noreferrer"
              aria-label={app.label + " (opens in a new tab)"} onClick={e => {
                const panel = e.currentTarget.closest("details");
                if (panel) panel.open = false;
                close?.();
              }}><app.icon size={17}/>{app.label}<ExternalLink size={14}/></a>;
      })}
    </nav>
  </details>;
}
