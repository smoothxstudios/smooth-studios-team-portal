"use client";

import { SlidersHorizontal, X, ChevronDown, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Choice } from "@/components/production-ui";
import { PRIORITY, STATUS } from "@/lib/shot-list";
import {
  DEFAULT_SHOT_FILTERS,
  hasShotFilters,
  SHOOTING_ORDER,
  STORY_ORDER,
  type ShotFilters,
} from "@/lib/shot-filters";

type ShotFilterBarProps = {
  filters: ShotFilters;
  onChange: (change: Partial<ShotFilters>) => void;
  scenes: string[];
  locations: string[];
  sort: string;
  setSort: (sort: string) => void;
  showFilters: boolean;
  onToggle: () => void;
};

export function ShotFilterBar({
  filters,
  onChange,
  scenes,
  locations,
  sort,
  setSort,
  showFilters,
  onToggle,
}: ShotFilterBarProps) {
  const { scene, status, priority, location, query } = filters;
  const activeFilters = hasShotFilters(filters);
  return (
    <>
      <Button className="mobile-filter-toggle" variant="outline" aria-expanded={showFilters} onClick={onToggle}>
        <SlidersHorizontal size={16} />
        Filters & sort{activeFilters ? " · Active" : ""}
        <ChevronDown size={16} />
      </Button>
      <div className={"filters " + (showFilters ? "filters-open" : "")}>
        <div className="search-box">
          <Search size={16} />
          <Input
            value={query}
            onChange={(e) => onChange({ query: e.target.value })}
            placeholder="Find a shot…"
            aria-label="Search shot descriptions and details"
          />
        </div>
        <Choice
          value={scene}
          onChange={(value) => onChange({ scene: value })}
          options={[DEFAULT_SHOT_FILTERS.scene, ...scenes]}
          label="Filter by scene"
        />
        <Choice
          value={status}
          onChange={(value) => onChange({ status: value })}
          options={[DEFAULT_SHOT_FILTERS.status, ...STATUS]}
          label="Filter by status"
        />
        <Choice
          value={priority}
          onChange={(value) => onChange({ priority: value })}
          options={[DEFAULT_SHOT_FILTERS.priority, ...PRIORITY]}
          label="Filter by priority"
        />
        <Choice
          value={location}
          onChange={(value) => onChange({ location: value })}
          options={[DEFAULT_SHOT_FILTERS.location, ...locations]}
          label="Filter by location"
        />
        {activeFilters && (
          <Button variant="ghost" onClick={() => onChange(DEFAULT_SHOT_FILTERS)}>
            <X size={14} />
            Clear
          </Button>
        )}
        <div className="sort-control">
          <Choice value={sort} onChange={setSort} options={[STORY_ORDER, SHOOTING_ORDER]} label="Sort shots" />
        </div>
      </div>
    </>
  );
}
