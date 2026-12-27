"use client";

import { StudioSwitcher } from "@/components/studio-switcher";
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import {
  Camera,
  Clapperboard,
  Eye,
  Plus,
  LayoutGrid,
  List,
  SlidersHorizontal,
  ArrowUp,
  ArrowDown,
  ImagePlus,
  Image as ImageIcon,
  Copy,
  Trash2,
  MoreHorizontal,
  Pencil,
  Check,
  Clock3,
  Film,
  MapPin,
  X,
  ChevronRight,
  ChevronDown,
  Loader2,
  FolderOpen,
  CheckCheck,
  CalendarDays,
  LayoutDashboard,
  Users,
  FileText,
  Wallet,
  Settings,
  Download,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Table, TableHeader, TableHead, TableBody, TableRow, TableCell } from "@/components/ui/table";
import {
  Sidebar,
  SidebarProvider,
  SidebarHeader,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { Empty, EmptyHeader, EmptyTitle, EmptyDescription, EmptyMedia } from "@/components/ui/empty";
import { Progress } from "@/components/ui/progress";
import { Toaster } from "@/components/ui/sonner";
import { toast } from "sonner";
import { request, errorText, Choice, RequestFailure } from "@/components/production-ui";
import { placeShotAtNumber } from "@/lib/shot-order";
import type { ProjectChange, MergeChoices } from "@/lib/project-merge";
import {
  ProjectDraftProvider,
  useProjectDraft,
  useOpenDrafts,
  ConflictReview,
  type PendingReview,
} from "@/components/project-collaboration";
import { ProductionToolbar, ProductionRefresh, ThemeToggle } from "@/components/production-chrome";
import {
  ProductionDataRefreshProvider,
  useProductionRead,
  useProductionRefresh,
} from "@/components/production-data-refresh";
import { scrollToolbarToTop } from "@/lib/toolbar-navigation.mjs";
import { AccountActions, useAccount } from "@/components/accounts";
import {
  ProductionProjects,
  ProductionModules,
  SECTION_LABELS,
  type ProductionSection,
} from "@/components/production-panels";
import { productionOf, hasModule } from "@/lib/production";
import { DashboardSettings } from "@/components/project-options";
import { ExportDialog } from "@/components/project-export";
import {
  DEFAULT_COLUMNS,
  GROUPS,
  STATUS,
  blankShot,
  exampleProject,
  summarize,
  timeLabel,
  type Project,
  type ProjectSummary,
  type Shot,
} from "@/lib/shot-list";
import { ReferenceImage } from "@/components/reference-image";
import { ShotEditor } from "@/components/shot-editor";
import { ProjectDialog, CustomizeDialog } from "@/components/project-dialogs";
import { ShotFilterBar } from "@/components/shot-filter-bar";
import {
  DEFAULT_SHOT_FILTERS,
  hasShotFilters,
  selectShots,
  STORY_ORDER,
  summarizeShots,
  type ShotFilters,
} from "@/lib/shot-filters";

const EMPTY_SHOTS: Shot[] = [];

function Badge({ value, kind = "status" }: { value: string; kind?: string }) {
  return (
    <span className={"tag " + kind + " " + value.toLowerCase().replaceAll(" ", "-")}>
      {kind === "status" && value === "Complete" ? <Check size={12} /> : null}
      {value}
    </span>
  );
}
export default function Workspace() {
  return (
    <ProductionDataRefreshProvider>
      <ProjectDraftProvider>
        <SidebarProvider style={{ "--sidebar-width": "256px" } as React.CSSProperties}>
          <ShotWorkspace />
          <Toaster richColors position="bottom-right" />
        </SidebarProvider>
      </ProjectDraftProvider>
    </ProductionDataRefreshProvider>
  );
}

function ShotWorkspace() {
  const [project, setProject] = useState<Project | null>(null),
    [projects, setProjects] = useState<ProjectSummary[]>([]);
  const { user } = useAccount();
  const accountId = user?.id;
  const admin = user?.admin;
  const projectId = project?.id;
  const syncedProjectId = project?.revision ? project.id : undefined;
  const [section, setSection] = useState<ProductionSection>("projects");
  const [loading, setLoading] = useState(true),
    [loadError, setLoadError] = useState(""),
    [saving, setSaving] = useState(false),
    [saveError, setSaveError] = useState("");
  const [view, setView] = useState("table");
  const [filters, setFilters] = useState(DEFAULT_SHOT_FILTERS);
  const [sort, setSort] = useState(STORY_ORDER);
  const { scene } = filters;
  function updateFilters(change: Partial<ShotFilters>) {
    setFilters((previous) => ({ ...previous, ...change }));
  }
  function clearFilters() {
    setFilters(DEFAULT_SHOT_FILTERS);
  }
  const [exportScope, setExportScope] = useState<"current" | "all" | null>(null),
    [showFilters, setShowFilters] = useState(false);
  const [editor, setEditor] = useState<{ shot: Shot; tab: string; base: Project } | null>(null),
    [customize, setCustomize] = useState(false),
    [projectDialog, setProjectDialog] = useState<"new" | "edit" | "copy" | null>(null);
  const [confirm, setConfirm] = useState<{ title: string; description: string; action: () => Promise<void> } | null>(
    null,
  );
  const canEdit = !!user?.admin || project?.canEdit === true;
  const canManage = !!user?.admin || project?.canManage === true;
  const locked = useRef(false);
  const requestSeq = useRef(0),
    mutationSeq = useRef(0);
  const { setOpenMobile, openMobile } = useSidebar();
  const toolbarScroll = useRef<ReturnType<typeof scrollToolbarToTop> | null>(null);
  const [toolbarRefresh, setToolbarRefresh] = useState<{ id: number; arrival: Promise<boolean> } | null>(null),
    [quietRefresh, setQuietRefresh] = useState(0);
  const refreshData = useProductionRefresh();
  useEffect(
    () => () => {
      toolbarScroll.current?.cancel();
      ++requestSeq.current;
    },
    [],
  );
  const projectRef = useRef<Project | null>(null),
    snapshots = useRef(new Map<string, Project>()),
    pendingRemote = useRef<Project | null>(null);
  const [remoteWaiting, setRemoteWaiting] = useState(false),
    [syncProblem, setSyncProblem] = useState(""),
    [review, setReview] = useState<PendingReview | null>(null);
  const reviewRef = useRef<PendingReview | null>(null),
    drafts = useOpenDrafts(),
    draftsRef = useRef(drafts);
  draftsRef.current = drafts;
  useProjectDraft(!!confirm);
  const adoptProject = useCallback((p: Project) => {
    projectRef.current = p;
    setProject(p);
    snapshots.current.set(p.id + ":" + p.revision, p);
    if (snapshots.current.size > 20) snapshots.current.delete(snapshots.current.keys().next().value!);
    if (!pendingRemote.current || pendingRemote.current.revision <= p.revision) {
      pendingRemote.current = null;
      setRemoteWaiting(false);
    }
    setProjects((previous) => [summarize(p), ...previous.filter((item) => item.id !== p.id)]);
  }, []);
  function finishReview(choices: MergeChoices | null) {
    reviewRef.current?.resolve(choices);
    reviewRef.current = null;
    setReview(null);
  }
  useEffect(
    () => () => {
      reviewRef.current?.resolve(null);
    },
    [],
  );
  const clearOpenProject = useCallback(() => {
    toolbarScroll.current?.cancel();
    toolbarScroll.current = null;
    ++requestSeq.current;
    reviewRef.current?.resolve(null);
    reviewRef.current = null;
    setReview(null);
    projectRef.current = null;
    snapshots.current.clear();
    pendingRemote.current = null;
    setRemoteWaiting(false);
    setSyncProblem("");
    setProject(null);
    setEditor(null);
    setCustomize(false);
    setProjectDialog(null);
    setExportScope(null);
    setConfirm(null);
    setSection("projects");
    setSaveError("");
    setLoadError("");
    setLoading(false);
  }, []);

  const loadProject = useCallback(
    async (id?: string) => {
      if (!accountId) return;
      const seq = ++requestSeq.current;
      setLoading(true);
      setLoadError("");
      setSaveError("");
      try {
        const list = id ? null : await request<{ projects: ProjectSummary[] }>("/api/projects");
        const p = id
          ? (await request<{ project: Project }>("/api/projects/" + id)).project
          : admin && !list?.projects.length
            ? exampleProject()
            : null;
        if (seq !== requestSeq.current) return;
        setEditor(null);
        setCustomize(false);
        setProjectDialog(null);
        pendingRemote.current = null;
        setRemoteWaiting(false);
        setSyncProblem("");
        if (list) setProjects(list.projects);
        if (p) adoptProject(p);
        else {
          projectRef.current = null;
          setProject(null);
        }
        setFilters(DEFAULT_SHOT_FILTERS);
        if (!p) setSection("projects");
      } catch (e) {
        if (seq === requestSeq.current) {
          if (e instanceof RequestFailure && [401, 403, 404].includes(e.status)) {
            clearOpenProject();
            setProjects((previous) => (e.status === 404 ? previous.filter((p) => p.id !== id) : []));
            if (e.status === 404) toast.info("This production is no longer available to your account.");
          } else setLoadError(errorText(e));
        }
      } finally {
        if (seq === requestSeq.current) setLoading(false);
      }
    },
    [adoptProject, clearOpenProject, accountId, admin],
  );
  useEffect(() => {
    loadProject();
  }, [loadProject]);
  useEffect(() => {
    if (drafts === 0 && !locked.current && pendingRemote.current) {
      const next = pendingRemote.current;
      if (next.id === projectRef.current?.id && next.revision > projectRef.current.revision) adoptProject(next);
      else {
        pendingRemote.current = null;
        setRemoteWaiting(false);
      }
    }
  }, [drafts, adoptProject]);
  useEffect(() => {
    if (!syncedProjectId) return;
    const id = syncedProjectId;
    let stopped = false,
      pending = false;
    async function sync() {
      if (
        stopped ||
        pending ||
        locked.current ||
        document.visibilityState === "hidden" ||
        projectRef.current?.id !== id
      )
        return;
      pending = true;
      const seq = requestSeq.current;
      try {
        const revision =
          pendingRemote.current?.id === id ? pendingRemote.current.revision : projectRef.current.revision;
        const result = await request<{ project?: Project; unchanged?: boolean }>(
          "/api/projects/" + id + "?since=" + revision,
        );
        if (stopped || seq !== requestSeq.current || projectRef.current?.id !== id || locked.current) return;
        setSyncProblem("");
        if (result.project && result.project.revision > projectRef.current.revision) {
          if (draftsRef.current) {
            if (!pendingRemote.current || result.project.revision > pendingRemote.current.revision)
              pendingRemote.current = result.project;
            setRemoteWaiting(true);
          } else adoptProject(result.project);
        }
      } catch (e) {
        if (!stopped && seq === requestSeq.current) {
          if (e instanceof RequestFailure && [401, 403, 404].includes(e.status)) {
            clearOpenProject();
            setProjects((previous) => (e.status === 404 ? previous.filter((p) => p.id !== id) : []));
            toast.info("Your access to this production has changed.");
          } else setSyncProblem("Reconnecting to team updates…");
        }
      } finally {
        pending = false;
      }
    }
    const timer = window.setInterval(sync, 6000);
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [syncedProjectId, adoptProject, clearOpenProject]);

  // Capture the current list at subscription time without restarting the timer after each refresh.
  const readProjectIds = useEffectEvent(() => new Set(projects.map((p) => p.id)));
  useEffect(() => {
    if (!accountId || admin) return;
    let stopped = false,
      pending = false;
    let knownIds = readProjectIds();
    async function refreshAccess() {
      if (pending || document.visibilityState === "hidden") return;
      pending = true;
      const seq = requestSeq.current;
      try {
        const result = await request<{ projects: ProjectSummary[] }>("/api/projects");
        if (stopped || seq !== requestSeq.current) return;
        const nextIds = new Set(result.projects.map((p) => p.id));
        if ([...knownIds].some((id) => !nextIds.has(id))) setExportScope(null);
        knownIds = nextIds;
        setProjects(result.projects);
        if (projectId && !nextIds.has(projectId)) {
          clearOpenProject();
          toast.info("Your access to this production has changed.");
        }
      } catch (e) {
        if (!stopped && seq === requestSeq.current && e instanceof RequestFailure && [401, 403].includes(e.status)) {
          clearOpenProject();
          setProjects([]);
        }
      } finally {
        pending = false;
      }
    }
    const timer = window.setInterval(refreshAccess, 30000);
    window.addEventListener("focus", refreshAccess);
    document.addEventListener("visibilitychange", refreshAccess);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshAccess);
      document.removeEventListener("visibilitychange", refreshAccess);
    };
  }, [accountId, admin, projectId, clearOpenProject]);
  // Read in place: opening a project again would reset filters and close drafts.
  const refreshWorkspace = useCallback(async () => {
    if (locked.current) return true;
    const seq = requestSeq.current,
      mutation = mutationSeq.current,
      active = projectRef.current;
    try {
      const [list, result] = await Promise.all([
        request<{ projects: ProjectSummary[] }>("/api/projects"),
        active?.revision
          ? request<{ project?: Project; unchanged?: boolean }>(
              "/api/projects/" + active.id + "?since=" + active.revision,
            )
          : Promise.resolve(null),
      ]);
      if (seq !== requestSeq.current || mutation !== mutationSeq.current || locked.current) return true;
      const current = projectRef.current;
      if (current?.id !== active?.id) return true;
      if (current?.revision && !list.projects.some((p) => p.id === current.id)) {
        clearOpenProject();
        setProjects(list.projects);
        toast.info("Your access to this production has changed.");
        return true;
      }
      setProjects(
        list.projects.map((p) =>
          current?.id === p.id && (current.updatedAt || 0) > p.updatedAt ? summarize(current) : p,
        ),
      );
      if (result?.project && current?.id === result.project.id && result.project.revision > current.revision) {
        if (draftsRef.current) {
          if (!pendingRemote.current || result.project.revision > pendingRemote.current.revision)
            pendingRemote.current = result.project;
          setRemoteWaiting(true);
        } else adoptProject(result.project);
      }
      setSyncProblem("");
      setLoadError("");
      return true;
    } catch (e) {
      if (seq !== requestSeq.current || mutation !== mutationSeq.current) return true;
      if (e instanceof RequestFailure && [401, 403, 404].includes(e.status)) {
        clearOpenProject();
        setProjects((previous) => (e.status === 404 ? previous.filter((p) => p.id !== active?.id) : []));
      } else setSyncProblem("Couldn’t update productions. Pull again to retry.");
      return false;
    }
  }, [adoptProject, clearOpenProject]);
  useProductionRead(refreshWorkspace, !!user, user?.id);
  async function persist(p: Project, message?: string, teamAccountIds?: string[], shotId?: string, editBase?: Project) {
    if (!user || (p.revision > 0 && !user.admin && p.canEdit !== true)) {
      toast.error("You no longer have permission to edit this production.");
      return false;
    }
    if (locked.current) return false;
    locked.current = true;
    ++mutationSeq.current;
    setSaving(true);
    setSaveError("");
    const seq = requestSeq.current;
    try {
      let result: { project: Project };
      if (p.revision) {
        const base = editBase || snapshots.current.get(p.id + ":" + p.revision);
        if (!base)
          throw new Error("The starting version of this draft is unavailable. Keep your draft open and try again.");
        const change: ProjectChange = { base, project: p, shotId };
        while (true) {
          try {
            result = await request<{ project: Project }>("/api/projects/" + p.id, "PATCH", change);
            break;
          } catch (e) {
            if (seq !== requestSeq.current) return false;
            if (
              !(e instanceof RequestFailure) ||
              e.status !== 409 ||
              !e.details?.conflicts?.length ||
              !e.details?.project
            )
              throw e;
            const choices = await new Promise<MergeChoices | null>((resolve) => {
              const next = { conflicts: e.details.conflicts, resolve, token: crypto.randomUUID() };
              reviewRef.current = next;
              setReview(next);
            });
            if (!choices || seq !== requestSeq.current) return false;
            change.choices = choices;
            change.reviewRevision = e.details.project.revision;
          }
        }
      } else
        result = await request<{ project: Project }>(
          "/api/projects",
          "POST",
          teamAccountIds ? { ...p, teamAccountIds } : p,
        );
      if (seq !== requestSeq.current) return false;
      adoptProject(result.project);
      setSyncProblem("");
      if (message) toast.success(message);
      return true;
    } catch (e) {
      if (seq !== requestSeq.current) return false;
      if (e instanceof RequestFailure && e.status === 404) {
        clearOpenProject();
        setProjects((prev) => prev.filter((x) => x.id !== p.id));
        toast.error("This production is no longer available to your account.");
      } else {
        setSaveError(errorText(e));
        toast.error(errorText(e));
      }
      return false;
    } finally {
      locked.current = false;
      setSaving(false);
    }
  }
  async function saveShot(shot: Shot) {
    const base = editor?.base || project;
    if (!base) return false;
    try {
      // Validate locally, then apply the move to the latest shared sequence on the server.
      const checked = placeShotAtNumber(base.shots, shot);
      const shots = base.revision
        ? base.shots.some((s) => s.id === shot.id)
          ? base.shots.map((s) => (s.id === shot.id ? shot : s))
          : [...base.shots, shot]
        : checked;
      return persist({ ...base, shots }, "Shot saved", undefined, shot.id, base);
    } catch (e) {
      toast.error(errorText(e));
      return false;
    }
  }
  function openShot(shot: Shot, tab = "details") {
    if (project) {
      setSaveError("");
      setEditor({ shot: structuredClone(shot), tab, base: project });
    }
  }
  function addShot() {
    if (project && canEdit) openShot(blankShot(project.shots, scene === DEFAULT_SHOT_FILTERS.scene ? "1" : scene));
  }
  const allShots = project?.shots ?? EMPTY_SHOTS;
  const { scenes, locations, sceneCounts, completed, duration, firstShotId, lastShotId } = useMemo(
    () => summarizeShots(allShots),
    [allShots],
  );
  const filtered = useMemo(() => selectShots(allShots, filters, sort), [allShots, filters, sort]);
  const activeFilters = hasShotFilters(filters);
  const columns = project?.columns || DEFAULT_COLUMNS;
  const visibleFields = project?.fields.filter((f) => f.visible) || [];
  const listed = project && !projects.some((p) => p.id === project.id) ? [summarize(project), ...projects] : projects;
  const projectSections = [
    ["overview", LayoutDashboard],
    ["shots", Clapperboard],
    ["crew", Users],
    ["files", FileText],
    ["schedule", CalendarDays],
    ["budget", Wallet],
  ] as const;
  function navigate(next: ProductionSection) {
    toolbarScroll.current?.cancel();
    toolbarScroll.current = null;
    setSection(next);
    setOpenMobile(false);
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }
  const toolbarProject = !!project && section !== "projects" && section !== "settings";
  const toolbarActive = section === "shots" ? (view === "storyboard" ? "storyboard" : "shots") : section;
  const toolbarItems = toolbarProject
    ? [
        { key: "projects", label: "Projects", icon: FolderOpen },
        { key: "overview", label: "Overview", icon: LayoutDashboard },
        { key: "shots", label: "Shots", icon: List },
        { key: "storyboard", label: "Storyboard", icon: LayoutGrid },
      ]
    : [
        { key: "projects", label: "Projects", icon: FolderOpen },
        { key: "new", label: "New", icon: Plus },
        { key: "settings", label: "Settings", icon: Settings },
      ];
  async function navigateToolbar(next: string) {
    if (locked.current || loading || draftsRef.current) return;
    toolbarScroll.current?.cancel();
    if (next === "new") {
      toolbarScroll.current = null;
      setProjectDialog("new");
      return;
    }
    const movement = scrollToolbarToTop(window);
    toolbarScroll.current = movement;
    if (next === toolbarActive) {
      setToolbarRefresh((previous) => ({ id: (previous?.id ?? 0) + 1, arrival: movement.finished }));
      await movement.finished;
      if (toolbarScroll.current === movement) toolbarScroll.current = null;
      return;
    }
    if (!(await movement.finished) || toolbarScroll.current !== movement) return;
    toolbarScroll.current = null;
    if (next === "storyboard" || next === "shots") {
      setView(next === "storyboard" ? "storyboard" : "table");
      navigate("shots");
    } else navigate(next as ProductionSection);
    setQuietRefresh((value) => value + 1);
  }
  function openProduction(id: string) {
    if (id !== project?.id || project.revision) loadProject(id);
    navigate("overview");
  }

  async function moveShot(shot: Shot, delta: number) {
    if (!project) return;
    const ordered = [...project.shots].sort((a, b) => a.order - b.order);
    const i = ordered.findIndex((s) => s.id === shot.id);
    const j = i + delta;
    if (j < 0 || j >= ordered.length) return;
    const moved = { ...shot, order: j + 1 };
    await persist(
      { ...project, shots: project.shots.map((s) => (s.id === shot.id ? moved : s)) },
      "Shooting order updated",
      undefined,
      shot.id,
      project,
    );
  }
  function duplicateShot(shot: Shot) {
    if (!project) return;
    const fresh = blankShot(project.shots, shot.scene);
    openShot({
      ...structuredClone(shot),
      id: fresh.id,
      number: fresh.number,
      order: fresh.order,
      status: "Planned",
      values: { ...shot.values, takes: "" },
    });
  }
  function deleteShot(shot: Shot) {
    setConfirm({
      title: "Delete shot " + shot.scene + "." + shot.number + "?",
      description: "This removes the shot and its reference links from this project.",
      action: async () => {
        if (project)
          await persist({ ...project, shots: project.shots.filter((s) => s.id !== shot.id) }, "Shot deleted");
      },
    });
  }
  function ShotMenu({ shot }: { shot: Shot }) {
    if (!canEdit) return null;
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label={"Actions for shot " + shot.scene + "." + shot.number}
            disabled={saving}
          >
            <MoreHorizontal size={18} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => openShot(shot)}>
            <Pencil />
            Edit shot
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => duplicateShot(shot)}>
            <Copy />
            Duplicate shot
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => moveShot(shot, -1)} disabled={shot.id === firstShotId}>
            <ArrowUp />
            Shoot earlier
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => moveShot(shot, 1)} disabled={shot.id === lastShotId}>
            <ArrowDown />
            Shoot later
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => deleteShot(shot)}>
            <Trash2 />
            Delete shot
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }
  function StatusControl({ shot }: { shot: Shot }) {
    if (!canEdit) return <Badge value={shot.status} />;
    return (
      <Choice
        value={shot.status}
        options={STATUS}
        label={"Status for shot " + shot.scene + "." + shot.number}
        onChange={(v) =>
          project &&
          persist({ ...project, shots: project.shots.map((s) => (s.id === shot.id ? { ...s, status: v } : s)) })
        }
        disabled={saving}
        className={"status-choice " + shot.status.toLowerCase().replaceAll(" ", "-")}
      />
    );
  }

  return (
    <>
      <Sidebar className="studio-sidebar">
        <SidebarHeader className="brand" style={{ justifyContent: "center", paddingBlock: 14 }}>
          <img
            src="/smooth-studios-logo.png"
            alt="Smooth Studios"
            style={{ width: 104, height: 64, objectFit: "contain" }}
          />
        </SidebarHeader>
        <SidebarContent>
          <StudioSwitcher current="production" />
          <SidebarGroup>
            <SidebarGroupLabel>WORKSPACE</SidebarGroupLabel>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={section === "projects"}
                  className="main-nav"
                  onClick={() => navigate("projects")}
                  disabled={saving}
                >
                  <LayoutDashboard />
                  <span>{user?.admin ? "All productions" : "Your productions"}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroup>
          {project && section !== "projects" && section !== "settings" && (
            <SidebarGroup>
              <SidebarGroupLabel>THIS PRODUCTION</SidebarGroupLabel>
              <SidebarMenu>
                {projectSections
                  .filter(([key]) => hasModule(project, key))
                  .map(([key, Icon]) => (
                    <SidebarMenuItem key={key}>
                      <SidebarMenuButton
                        isActive={section === key}
                        disabled={saving || loading}
                        onClick={() => navigate(key)}
                      >
                        <Icon />
                        <span>{SECTION_LABELS[key]}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
              </SidebarMenu>
            </SidebarGroup>
          )}
          <SidebarGroup>
            <div className="sidebar-label-row">
              <SidebarGroupLabel>PROJECTS</SidebarGroupLabel>
              {user && (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="New production"
                  disabled={saving || loading}
                  onClick={() => setProjectDialog("new")}
                >
                  <Plus size={16} />
                </Button>
              )}
            </div>
            <SidebarMenu>
              {listed.map((p) => (
                <SidebarMenuItem key={p.id}>
                  <SidebarMenuButton
                    isActive={p.id === project?.id && section !== "projects" && section !== "settings"}
                    className="project-nav"
                    disabled={saving || loading}
                    onClick={() => openProduction(p.id)}
                  >
                    <FolderOpen />
                    <span>{p.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroup>
          {section === "shots" && scenes.length > 0 && (
            <SidebarGroup>
              <SidebarGroupLabel>SCENES</SidebarGroupLabel>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={scene === DEFAULT_SHOT_FILTERS.scene}
                    onClick={() => {
                      updateFilters({ scene: DEFAULT_SHOT_FILTERS.scene });
                      setOpenMobile(false);
                    }}
                  >
                    <Film />
                    <span>All scenes</span>
                    <span className="side-count">{allShots.length}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                {scenes.map((s) => (
                  <SidebarMenuItem key={s}>
                    <SidebarMenuButton
                      isActive={scene === s}
                      onClick={() => {
                        updateFilters({ scene: s });
                        setOpenMobile(false);
                      }}
                    >
                      <span className="scene-number">{s.padStart(2, "0")}</span>
                      <span>Scene {s}</span>
                      <span className="side-count">{sceneCounts.get(s)}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroup>
          )}
        </SidebarContent>
        <SidebarFooter className="production-sidebar-footer">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={section === "settings"}
                onClick={() => navigate("settings")}
                disabled={saving}
              >
                <Settings size={17} />
                <span>Settings</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
          <div className="side-footer">
            <span className="owner-avatar">{user?.name.trim().charAt(0) || "S"}</span>
            <div>
              <strong>{user?.name || "Smooth Studios"}</strong>
              <small>{user?.admin ? "Owner · All projects" : "Team · Your projects"}</small>
            </div>
          </div>
        </SidebarFooter>
      </Sidebar>
      <main className="workspace-main">
        <header className="topbar">
          <div className="breadcrumb">
            <SidebarTrigger aria-label="Toggle project navigation" />
            <span>Productions</span>
            <ChevronRight size={14} />
            <strong>{section === "projects" && !user?.admin ? "Your productions" : SECTION_LABELS[section]}</strong>
          </div>
          <span className="save-state" role="status" title="Team updates sync automatically">
            {saving ? (
              <>
                <Loader2 size={14} className="spin" />
                Saving…
              </>
            ) : saveError ? (
              <>
                <X size={14} />
                Not saved
              </>
            ) : syncProblem ? (
              <>
                <Loader2 size={14} className="spin" />
                Reconnecting…
              </>
            ) : remoteWaiting ? (
              <>Team Updates</>
            ) : project?.revision ? (
              <>
                <CheckCheck size={16} />
                Saved
              </>
            ) : null}
          </span>
          <ThemeToggle />
          <AccountActions />
        </header>
        <ProductionRefresh
          onRefresh={refreshData}
          blocked={openMobile || saving || loading || drafts > 0}
          page={section + ":" + view + ":" + (project?.id || "")}
          request={toolbarRefresh}
          quietRequestId={quietRefresh}
        />
        <div className="production-refresh-body">
          {loading ? (
            <div className="workspace-loading">
              <Loader2 className="spin" />
              <p>Opening your productions…</p>
            </div>
          ) : loadError ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <FolderOpen />
                </EmptyMedia>
                <EmptyTitle>Couldn’t open your projects</EmptyTitle>
                <EmptyDescription>{loadError}</EmptyDescription>
              </EmptyHeader>
              <Button onClick={() => loadProject()}>Try again</Button>
            </Empty>
          ) : section === "settings" ? (
            <DashboardSettings admin={!!user?.admin} />
          ) : section === "projects" ? (
            <ProductionProjects
              projects={listed}
              admin={!!user?.admin}
              onNew={() => setProjectDialog("new")}
              onOpen={openProduction}
              onExport={() => setExportScope("all")}
            />
          ) : (
            project &&
            user && (
              <>
                <section className="project-heading">
                  <div>
                    <div className="eyebrow">{SECTION_LABELS[section].toUpperCase()}</div>
                    <div className="title-line">
                      <h1>{project.title}</h1>
                      {canEdit && (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Edit project details"
                          onClick={() => setProjectDialog("edit")}
                          disabled={saving}
                        >
                          <Pencil size={17} />
                        </Button>
                      )}
                    </div>
                    <div className="project-meta">
                      <span>
                        <Clapperboard size={14} />
                        {project.client || "Smooth Studios"}
                      </span>
                      <span>
                        <CalendarDays size={14} />
                        {project.date
                          ? new Date(project.date + "T12:00:00").toLocaleDateString(undefined, {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })
                          : "Shoot date not set"}
                      </span>
                      <span className="project-stage">{productionOf(project).stage}</span>
                    </div>
                  </div>
                  <div className="project-actions">
                    <Button variant="outline" onClick={() => setExportScope("current")} disabled={saving}>
                      <Download size={16} />
                      Export PDF
                    </Button>
                    {user && (
                      <>
                        <Button
                          className="new-production-action"
                          variant="outline"
                          onClick={() => setProjectDialog("new")}
                          disabled={saving}
                        >
                          <Plus />
                          New production
                        </Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="outline" size="icon" aria-label="Project actions" disabled={saving}>
                              <MoreHorizontal />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => setProjectDialog("edit")}>
                              <Pencil />
                              Project details
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => setProjectDialog("copy")}>
                              <Copy />
                              Copy shot list to new project
                            </DropdownMenuItem>
                            {project.revision > 0 && canManage && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  variant="destructive"
                                  onSelect={() =>
                                    setConfirm({
                                      title: "Delete this production?",
                                      description:
                                        "This removes the shot list, crew assignments, tasks, schedules, documents, and expenses for " +
                                        project.title +
                                        ". This cannot be undone.",
                                      action: async () => {
                                        try {
                                          await request("/api/projects/" + project.id, "DELETE");
                                          await loadProject();
                                          setSection("projects");
                                          toast.success("Production deleted");
                                        } catch (e) {
                                          toast.error(errorText(e));
                                        }
                                      },
                                    })
                                  }
                                >
                                  <Trash2 />
                                  Delete production
                                </DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </>
                    )}
                  </div>
                </section>
                <div className="mobile-section-picker">
                  <Choice
                    label="Project section"
                    value={SECTION_LABELS[section]}
                    options={projectSections
                      .filter(([key]) => hasModule(project, key))
                      .map(([key]) => SECTION_LABELS[key])}
                    onChange={(label) => {
                      const item = projectSections.find(([key]) => SECTION_LABELS[key] === label);
                      if (item) navigate(item[0]);
                    }}
                  />
                </div>
                {project.brief && <p className="project-brief">{project.brief}</p>}
                {saveError && (
                  <div className="error-banner" role="alert">
                    <span>{saveError}</span>
                    <Button variant="ghost" size="icon" onClick={() => setSaveError("")} aria-label="Dismiss error">
                      <X size={16} />
                    </Button>
                  </div>
                )}
                {section !== "shots" ? (
                  <ProductionModules
                    key={project.id}
                    section={section}
                    project={project}
                    user={user}
                    canEdit={canEdit}
                    save={persist}
                    saving={saving}
                    onSection={navigate}
                  />
                ) : (
                  <>
                    <section className="summary-strip" aria-label="Project overview">
                      <div className="summary-item">
                        <span className="summary-icon">
                          <Film />
                        </span>
                        <div>
                          <strong>
                            {allShots.length.toString().padStart(2, "0")} <small>shots</small>
                          </strong>
                          <span>{scenes.length} scenes</span>
                        </div>
                      </div>
                      <div className="summary-item">
                        <span className="summary-icon">
                          <CheckCheck />
                        </span>
                        <div>
                          <strong>
                            {completed.toString().padStart(2, "0")} <small>complete</small>
                          </strong>
                          <Progress
                            className="mini-progress"
                            value={allShots.length ? (completed / allShots.length) * 100 : 0}
                            aria-label="Shots completed"
                          />
                        </div>
                      </div>
                      <div className="summary-item">
                        <span className="summary-icon">
                          <Camera />
                        </span>
                        <div>
                          <strong>{timeLabel(duration)}</strong>
                          <span>Planned screen time</span>
                        </div>
                      </div>
                    </section>

                    <Tabs value={view} onValueChange={setView} className="workspace-tabs">
                      <div className="workspace-toolbar">
                        <TabsList className="view-tabs">
                          <TabsTrigger value="table">
                            <List size={16} />
                            <span className="desktop-label">Table</span>
                            <span className="mobile-label">Shot cards</span>
                          </TabsTrigger>
                          <TabsTrigger value="storyboard">
                            <LayoutGrid size={16} />
                            Storyboard
                          </TabsTrigger>
                        </TabsList>
                        {canEdit && (
                          <div className="toolbar-actions">
                            <Button variant="outline" onClick={() => setCustomize(true)} disabled={saving}>
                              <SlidersHorizontal size={16} />
                              <span>Customize</span>
                            </Button>
                            <Button onClick={addShot} disabled={saving}>
                              <Plus size={17} />
                              Add shot
                            </Button>
                          </div>
                        )}
                      </div>
                      <ShotFilterBar
                        filters={filters}
                        onChange={updateFilters}
                        scenes={scenes}
                        locations={locations}
                        sort={sort}
                        setSort={setSort}
                        showFilters={showFilters}
                        onToggle={() => setShowFilters((v) => !v)}
                      />
                      <div className="result-line">
                        <span>
                          {activeFilters ? filtered.length + " of " : ""}
                          {allShots.length} shots{scene !== DEFAULT_SHOT_FILTERS.scene ? " · Scene " + scene : ""}
                        </span>
                        <span>
                          {!canEdit
                            ? "Open a shot to view its details and references"
                            : view === "table"
                              ? "Click a shot to edit its details"
                              : "Click a frame to add reference images"}
                        </span>
                      </div>
                      {!filtered.length ? (
                        <Empty className="shots-empty">
                          <EmptyHeader>
                            <EmptyMedia variant="icon">
                              <Clapperboard />
                            </EmptyMedia>
                            <EmptyTitle>
                              {allShots.length ? "No shots match these filters" : "Your next production starts here"}
                            </EmptyTitle>
                            <EmptyDescription>
                              {allShots.length
                                ? "Adjust your filters to see more of the shot list."
                                : "Add your first shot, then build the scene with descriptions, camera choices, and image references."}
                            </EmptyDescription>
                          </EmptyHeader>
                          {(allShots.length > 0 || canEdit) && (
                            <Button onClick={allShots.length ? clearFilters : addShot}>
                              {allShots.length ? "Clear filters" : "Add first shot"}
                            </Button>
                          )}
                        </Empty>
                      ) : (
                        <>
                          <TabsContent value="table" className="table-panel">
                            <div className="desktop-shot-table">
                              <Table className="shot-table">
                                <TableHeader>
                                  <TableRow>
                                    <TableHead className="shot-number-cell">Scene / Shot</TableHead>
                                    {columns.includes("references") && <TableHead>Pictures</TableHead>}
                                    <TableHead className="description-cell">Description</TableHead>
                                    {columns.includes("status") && <TableHead>Status</TableHead>}
                                    {visibleFields.map((f) => (
                                      <TableHead key={f.key}>{f.label}</TableHead>
                                    ))}
                                    {columns.includes("priority") && <TableHead>Priority</TableHead>}
                                    {columns.includes("order") && <TableHead>Shoot order</TableHead>}
                                    {columns.includes("setup") && <TableHead>Setup</TableHead>}
                                    {columns.includes("duration") && <TableHead>Duration</TableHead>}
                                    <TableHead>
                                      <span className="sr-only">Actions</span>
                                    </TableHead>
                                  </TableRow>
                                </TableHeader>
                                <TableBody>
                                  {filtered.map((shot, i) => (
                                    <TableRow
                                      key={shot.id}
                                      className={
                                        (shot.status === "Complete" ? "completed-row " : "") +
                                        (i === 0 || filtered[i - 1].scene !== shot.scene ? "scene-start" : "")
                                      }
                                    >
                                      <TableCell className="shot-number-cell">
                                        <button className="shot-number" onClick={() => openShot(shot)}>
                                          <span>{shot.scene.padStart(2, "0")}</span>
                                          <strong>{shot.number.padStart(2, "0")}</strong>
                                        </button>
                                      </TableCell>
                                      {columns.includes("references") && (
                                        <TableCell>
                                          <button
                                            className="table-image"
                                            onClick={() => openShot(shot, "images")}
                                            aria-label={
                                              (canEdit ? "Edit" : "View") +
                                              " images for shot " +
                                              shot.scene +
                                              "." +
                                              shot.number
                                            }
                                          >
                                            {shot.references.length ? (
                                              <>
                                                <ReferenceImage image={shot.references[0]} />
                                                {shot.references.length > 1 && (
                                                  <span className="image-count">+{shot.references.length - 1}</span>
                                                )}
                                              </>
                                            ) : (
                                              <>
                                                <ImagePlus size={20} />
                                                <span>{canEdit ? "Add image" : "No image"}</span>
                                              </>
                                            )}
                                          </button>
                                        </TableCell>
                                      )}
                                      <TableCell className="description-cell">
                                        <button className="description-button" onClick={() => openShot(shot)}>
                                          {shot.description ||
                                            (canEdit ? "Add shot description" : "No description yet")}
                                        </button>
                                      </TableCell>
                                      {columns.includes("status") && (
                                        <TableCell>
                                          <StatusControl shot={shot} />
                                        </TableCell>
                                      )}
                                      {visibleFields.map((f) => (
                                        <TableCell key={f.key}>
                                          <button
                                            className="cell-edit"
                                            onClick={() =>
                                              openShot(
                                                shot,
                                                f.group === GROUPS[1] || f.group === GROUPS[2]
                                                  ? "production"
                                                  : f.group === GROUPS[3]
                                                    ? "schedule"
                                                    : "details",
                                              )
                                            }
                                          >
                                            {shot.values[f.key] || <span className="muted">—</span>}
                                          </button>
                                        </TableCell>
                                      ))}
                                      {columns.includes("priority") && (
                                        <TableCell>
                                          <Badge value={shot.priority} kind="priority" />
                                        </TableCell>
                                      )}
                                      {columns.includes("order") && (
                                        <TableCell>
                                          <span className="order-number">{String(shot.order).padStart(2, "0")}</span>
                                        </TableCell>
                                      )}
                                      {columns.includes("setup") && (
                                        <TableCell>
                                          <button
                                            className="cell-edit nowrap"
                                            onClick={() => openShot(shot, "schedule")}
                                          >
                                            {shot.setup ? shot.setup + " min" : "—"}
                                          </button>
                                        </TableCell>
                                      )}
                                      {columns.includes("duration") && (
                                        <TableCell>
                                          <button
                                            className="cell-edit nowrap"
                                            onClick={() => openShot(shot, "schedule")}
                                          >
                                            {timeLabel(shot.duration)}
                                          </button>
                                        </TableCell>
                                      )}
                                      <TableCell>
                                        <ShotMenu shot={shot} />
                                      </TableCell>
                                    </TableRow>
                                  ))}
                                </TableBody>
                              </Table>
                            </div>
                            <div className="mobile-shot-list">
                              {filtered.map((shot) => (
                                <article
                                  className={"mobile-shot-card " + (shot.status === "Complete" ? "is-complete" : "")}
                                  key={shot.id}
                                >
                                  <div className="mobile-shot-heading">
                                    <strong>
                                      Scene {shot.scene} / Shot {shot.number}
                                    </strong>
                                    <ShotMenu shot={shot} />
                                  </div>
                                  <div className="mobile-shot-status">
                                    <StatusControl shot={shot} />
                                    <Badge value={shot.priority} kind="priority" />
                                  </div>
                                  {shot.references.length > 0 && (
                                    <button
                                      className="mobile-shot-image"
                                      onClick={() => openShot(shot, "images")}
                                      aria-label={"Reference images for shot " + shot.scene + "." + shot.number}
                                    >
                                      <ReferenceImage image={shot.references[0]} />
                                      <span>
                                        {shot.references.length} reference{shot.references.length === 1 ? "" : "s"}
                                      </span>
                                    </button>
                                  )}
                                  <p className="mobile-shot-description">{shot.description || "No description yet."}</p>
                                  <dl className="mobile-shot-facts">
                                    {project.fields
                                      .filter((f) => ["size", "angle", "direction", "movement"].includes(f.key))
                                      .map((f) => (
                                        <div key={f.key}>
                                          <dt>{f.label}</dt>
                                          <dd>{shot.values[f.key] || "Not set"}</dd>
                                        </div>
                                      ))}
                                  </dl>
                                  <details className="mobile-shot-details">
                                    <summary>
                                      All shot details
                                      <ChevronDown size={16} />
                                    </summary>
                                    <dl className="mobile-shot-facts">
                                      <div>
                                        <dt>Shooting order</dt>
                                        <dd>{shot.order}</dd>
                                      </div>
                                      <div>
                                        <dt>Setup</dt>
                                        <dd>{shot.setup} min</dd>
                                      </div>
                                      <div>
                                        <dt>Duration</dt>
                                        <dd>{timeLabel(shot.duration)}</dd>
                                      </div>
                                      {project.fields
                                        .filter((f) => !["size", "angle", "direction", "movement"].includes(f.key))
                                        .map((f) => (
                                          <div key={f.key} className={f.type === "textarea" ? "wide" : ""}>
                                            <dt>{f.label}</dt>
                                            <dd>{shot.values[f.key] || "Not set"}</dd>
                                          </div>
                                        ))}
                                    </dl>
                                  </details>
                                  <Button variant="outline" onClick={() => openShot(shot)}>
                                    {canEdit ? <Pencil size={16} /> : <Eye size={16} />}{" "}
                                    {canEdit ? "Edit shot" : "View shot"}
                                  </Button>
                                </article>
                              ))}
                            </div>
                            {canEdit && (
                              <button className="add-table-row" onClick={addShot} disabled={saving}>
                                <Plus size={16} />
                                Add a shot
                              </button>
                            )}
                          </TabsContent>
                          <TabsContent value="storyboard">
                            <div className="storyboard-grid">
                              {filtered.map((shot) => (
                                <article
                                  key={shot.id}
                                  className={"shot-card " + (shot.status === "Complete" ? "is-complete" : "")}
                                >
                                  <div className="card-top">
                                    <button className="card-number" onClick={() => openShot(shot)}>
                                      SCENE {shot.scene.padStart(2, "0")}
                                      <span>/</span>SHOT {shot.number.padStart(2, "0")}
                                    </button>
                                    <ShotMenu shot={shot} />
                                  </div>
                                  <button
                                    className={"story-frame " + (!shot.references.length ? "empty-frame" : "")}
                                    onClick={() => openShot(shot, "images")}
                                    aria-label={"Images for shot " + shot.scene + "." + shot.number}
                                  >
                                    {shot.references.length ? (
                                      <>
                                        <ReferenceImage image={shot.references[0]} />
                                        <span className="frame-counter">
                                          <ImageIcon size={13} />
                                          {shot.references.length}
                                        </span>
                                      </>
                                    ) : (
                                      <>
                                        <ImagePlus size={28} />
                                        <span>{canEdit ? "Add reference image" : "No reference images"}</span>
                                        <small>Storyboard, photo, or frame grab</small>
                                      </>
                                    )}
                                  </button>
                                  <div className="card-content">
                                    <div className="framing-tags">
                                      {["size", "movement"].map(
                                        (key) => shot.values[key] && <span key={key}>{shot.values[key]}</span>,
                                      )}
                                    </div>
                                    <button className="card-description" onClick={() => openShot(shot)}>
                                      {shot.description || (canEdit ? "Add shot description" : "No description yet")}
                                    </button>
                                    <div className="card-detail-line">
                                      <span>
                                        <MapPin size={13} />
                                        {shot.values.location || "Location not set"}
                                      </span>
                                      <span>
                                        <Clock3 size={13} />
                                        {shot.setup || 0} min setup
                                      </span>
                                    </div>
                                    <div className="card-bottom">
                                      <StatusControl shot={shot} />
                                      <Badge value={shot.priority} kind="priority" />
                                    </div>
                                  </div>
                                </article>
                              ))}
                              {canEdit && (
                                <button className="new-shot-card" onClick={addShot} disabled={saving}>
                                  <span>
                                    <Plus size={25} />
                                  </span>
                                  Add a shot
                                </button>
                              )}
                            </div>
                          </TabsContent>
                        </>
                      )}
                      <footer className="workspace-foot">
                        <span>
                          SMOOTH STUDIOS <span className="foot-slash">/</span> SHOT LIST
                        </span>
                      </footer>
                    </Tabs>
                  </>
                )}
              </>
            )
          )}
        </div>
        <ProductionToolbar
          items={toolbarItems}
          active={toolbarActive}
          onNavigate={navigateToolbar}
          hidden={
            openMobile ||
            !!editor ||
            customize ||
            !!projectDialog ||
            !!confirm ||
            !!review ||
            !!exportScope ||
            drafts > 0
          }
          disabled={saving || loading}
        />
      </main>
      {project && editor && (
        <ShotEditor
          key={editor.shot.id}
          initial={editor.shot}
          initialTab={editor.tab}
          canEdit={canEdit}
          projectId={syncedProjectId}
          fields={project.fields}
          saving={saving}
          onSave={saveShot}
          onClose={() => setEditor(null)}
        />
      )}
      {project && canEdit && customize && (
        <CustomizeDialog
          project={project}
          saving={saving}
          onSave={async (fields, columns) => {
            const ok = await persist({ ...project, fields, columns }, "Categories updated");
            if (ok) setCustomize(false);
          }}
          onClose={() => setCustomize(false)}
        />
      )}
      {projectDialog && user && (projectDialog !== "edit" || canEdit) && (
        <ProjectDialog
          mode={projectDialog}
          project={project}
          saving={saving}
          onClose={() => setProjectDialog(null)}
          onSave={async (p, teamAccountIds) => {
            const ok = await persist(
              p,
              projectDialog === "edit" ? "Project updated" : "Project created",
              teamAccountIds,
            );
            if (ok) {
              clearFilters();
              if (projectDialog !== "edit" || !hasModule(p, section)) setSection("overview");
              setProjectDialog(null);
            }
          }}
        />
      )}
      {review && <ConflictReview key={review.token} review={review} onDone={finishReview} />}
      {exportScope && (
        <ExportDialog scope={exportScope} project={project} projects={listed} onClose={() => setExportScope(null)} />
      )}
      <AlertDialog open={!!confirm} onOpenChange={(v) => !v && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirm?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => confirm?.action()}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
