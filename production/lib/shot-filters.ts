import type { Shot } from "./shot-list";
import { compareStoryOrder } from "./shot-order";

// Sorting is independent of filtering. Clearing a search keeps the chosen order.
export const DEFAULT_SHOT_FILTERS = {
  scene: "All scenes",
  status: "All statuses",
  priority: "All priorities",
  location: "All locations",
  query: "",
};
export type ShotFilters = typeof DEFAULT_SHOT_FILTERS;
export const STORY_ORDER = "Story order";
export const SHOOTING_ORDER = "Shooting order";

export function hasShotFilters(filters: ShotFilters) {
  return (Object.keys(DEFAULT_SHOT_FILTERS) as (keyof ShotFilters)[]).some(
    (key) => filters[key] !== DEFAULT_SHOT_FILTERS[key],
  );
}

export function selectShots(shots: Shot[], filters: ShotFilters, sort: string) {
  const query = filters.query.toLowerCase();
  const { scene, status, priority, location } = filters;
  const defaults = DEFAULT_SHOT_FILTERS;
  const matches = shots.filter((shot) => {
    if (scene !== defaults.scene && shot.scene !== scene) return false;
    if (status !== defaults.status && shot.status !== status) return false;
    if (priority !== defaults.priority && shot.priority !== priority) return false;
    if (location !== defaults.location && shot.values.location !== location) return false;
    if (!query) return true;
    const fields = [shot.scene, shot.number, shot.description, ...Object.values(shot.values)];
    return fields.join(" ").toLowerCase().includes(query);
  });
  return matches.sort(sort === SHOOTING_ORDER ? (a, b) => a.order - b.order : compareStoryOrder);
}

// The sidebar, summary and move controls describe the whole project, even during a search.
export function summarizeShots(shots: Shot[]) {
  const sceneCounts = new Map<string, number>();
  const locations = new Set<string>();
  let completed = 0;
  let duration = 0;
  let first: Shot | undefined;
  let last: Shot | undefined;
  for (const shot of shots) {
    sceneCounts.set(shot.scene, (sceneCounts.get(shot.scene) ?? 0) + 1);
    if (shot.values.location) locations.add(shot.values.location);
    if (shot.status === "Complete") completed++;
    if (shot.status !== "Skipped") duration += shot.duration;
    if (!first || shot.order < first.order) first = shot;
    if (!last || shot.order > last.order) last = shot;
  }
  return {
    sceneCounts,
    scenes: [...sceneCounts.keys()].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
    locations: [...locations].sort(),
    completed,
    duration,
    firstShotId: first?.id,
    lastShotId: last?.id,
  };
}
