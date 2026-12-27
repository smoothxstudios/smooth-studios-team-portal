"use client";

import { useEffect, useRef, useState } from "react";
import { rentalAlertTargetId } from "@/lib/alert-target.mjs";
import type { ViewKey } from "@/lib/dashboard-presentation";
import { dashboardViewForHash, isNotificationHash } from "@/lib/notification-navigation.mjs";
import { activateToolbarTab, scrollToolbarToTop } from "@/lib/toolbar-navigation.mjs";
import type { DashboardAlert } from "@/lib/use-alerts";
import type { CreativeWorkState } from "@/lib/use-creative-work";

type AlertFocus = { target: DashboardAlert["target"]; id: string };
type RefreshRequest = { id: number; arrival: Promise<boolean> };

export function useDashboardNavigation(isOwner: boolean, refreshCreative: CreativeWorkState["refresh"]) {
  const [teamSetupOpen, setTeamSetupOpen] = useState(
    () => isOwner && typeof window !== "undefined" && window.location.hash.startsWith("#setup-team"),
  );
  const [view, setView] = useState<ViewKey>(teamSetupOpen ? "team" : "overview");
  const [focusedAlert, setFocusedAlert] = useState<AlertFocus | null>(null);
  const [alertWorkLoading, setAlertWorkLoading] = useState(false);
  const [toolbarRefresh, setToolbarRefresh] = useState<RefreshRequest | null>(null);
  const [quietRefresh, setQuietRefresh] = useState(0);
  const toolbarScroll = useRef<ReturnType<typeof scrollToolbarToTop> | null>(null);

  function cancelScroll() {
    toolbarScroll.current?.cancel();
    toolbarScroll.current = null;
  }

  useEffect(() => {
    // Links can change the view while a previous tab is still scrolling.
    cancelScroll();
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    return cancelScroll;
  }, [view]);

  useEffect(() => {
    function followHash() {
      const { hash } = window.location;
      if (isNotificationHash(hash)) setFocusedAlert(null);
      const destination = dashboardViewForHash(hash, isOwner);
      if (destination) setView(destination);
    }
    followHash();
    window.addEventListener("hashchange", followHash);
    return () => window.removeEventListener("hashchange", followHash);
  }, [isOwner]);

  function navigate(next: ViewKey) {
    cancelScroll();
    setFocusedAlert(null);
    setView(next);
  }

  function navigateToolbar(next: ViewKey) {
    return activateToolbarTab({
      active: view,
      next,
      movement: toolbarScroll,
      scroll: () => scrollToolbarToTop(window),
      navigate,
      refreshDestination: () => {
        setToolbarRefresh(null);
        setQuietRefresh((value) => value + 1);
      },
      refreshCurrent: (arrival) => setToolbarRefresh((previous) => ({ id: (previous?.id ?? 0) + 1, arrival })),
    });
  }

  async function openAlert(alert: DashboardAlert) {
    cancelScroll();
    const { target, targetId } = alert;
    setFocusedAlert(targetId ? { target, id: targetId } : null);
    if (target === "quiz") {
      setView("overview");
      if (window.location.hash === "#daily-quiz") window.dispatchEvent(new Event("hashchange"));
      else window.location.hash = "#daily-quiz";
      return;
    }
    if (target === "creative" || target === "payouts") {
      setView(target);
      setAlertWorkLoading(true);
      try {
        await refreshCreative();
      } finally {
        setAlertWorkLoading(false);
      }
      return;
    }
    setView(target === "settings" || target === "alerts" || target === "availability" ? target : "scheduling");
  }

  function openCreative(id?: string) {
    setFocusedAlert(id ? { target: "creative", id } : null);
    setView("creative");
  }

  function openAppointment(id: string) {
    const target = rentalAlertTargetId(id);
    setFocusedAlert(target ? { target: "scheduling", id: target } : null);
    setView("scheduling");
  }

  function openSource(kind: "rental" | "creative", id: string) {
    const target = kind === "rental" ? "scheduling" : "creative";
    const focusId = kind === "rental" ? rentalAlertTargetId(id) : id;
    setFocusedAlert(focusId ? { target, id: focusId } : null);
    setView(focusId ? target : "rentals");
    if (kind === "creative") void refreshCreative();
  }

  return {
    view,
    setView,
    teamSetupOpen,
    setTeamSetupOpen,
    navigate,
    navigateToolbar,
    toolbarRefresh,
    quietRefresh,
    openAlert,
    openAppointment,
    openCreative,
    openSource,
    focusedAlert,
    alertWorkLoading,
    closeFocus: () => setFocusedAlert(null),
    openChecklist: () => navigate("checklists"),
  };
}
