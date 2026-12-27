"use client";

import { useRef, useState } from "react";
import { Plus, SlidersHorizontal, Trash2, Pencil, Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { Choice, FormField } from "@/components/production-ui";
import { useProjectDraft } from "@/components/project-collaboration";
import { productionOf, defaultProduction, STAGES } from "@/lib/production";
import { ModulePicker, TeamPicker } from "@/components/project-options";
import {
  BASE_COLUMNS,
  DEFAULT_COLUMNS,
  FIELDS,
  GROUPS,
  blankProject,
  uid,
  type Field,
  type Project,
} from "@/lib/shot-list";

export function CustomizeDialog({
  project,
  saving,
  onSave,
  onClose,
  creating = false,
}: {
  project: Project;
  saving: boolean;
  creating?: boolean;
  onSave: (f: Field[], c: string[]) => Promise<void>;
  onClose: () => void;
}) {
  useProjectDraft();
  const [fields, setFields] = useState(() => structuredClone(project.fields)),
    [columns, setColumns] = useState(project.columns || DEFAULT_COLUMNS),
    [editKey, setEditKey] = useState<string | null>(null),
    [newName, setNewName] = useState(""),
    [newType, setNewType] = useState("text"),
    [newOptions, setNewOptions] = useState(""),
    [newGroup, setNewGroup] = useState(GROUPS[0]),
    [error, setError] = useState("");
  const edited = fields.find((f) => f.key === editKey);
  function patch(key: string, p: Partial<Field>) {
    setFields((fs) => fs.map((f) => (f.key === key ? { ...f, ...p } : f)));
  }
  function add() {
    if (!newName.trim()) {
      setError("Name your category first.");
      return;
    }
    const opts = [
      ...new Set(
        newOptions
          .split("\n")
          .map((x) => x.trim())
          .filter(Boolean),
      ),
    ];
    if (newType === "select" && (!opts.length || opts.length > 100 || opts.some((o) => o.length > 160))) {
      setError("Add 1–100 dropdown options, up to 160 characters each.");
      return;
    }
    if (fields.length >= 60) {
      setError("You can add up to 60 categories.");
      return;
    }
    setFields((fs) => [
      ...fs,
      {
        key: "custom_" + uid(),
        label: newName.trim(),
        type: newType as Field["type"],
        group: newGroup,
        visible: true,
        custom: true,
        ...(newType === "select" ? { options: opts } : {}),
      },
    ]);
    setNewName("");
    setNewOptions("");
    setError("");
    toast.success("Category added to this draft");
  }
  async function save() {
    const clean = fields.map((f) => ({
      ...f,
      label: f.label.trim(),
      ...(f.options ? { options: [...new Set(f.options.map((x) => x.trim()).filter(Boolean))] } : {}),
    }));
    if (
      clean.some(
        (f) =>
          !f.label ||
          f.label.length > 80 ||
          (f.type === "select" &&
            (!f.options?.length || f.options.length > 100 || f.options.some((o) => o.length > 160))),
      )
    ) {
      setError("Use names up to 80 characters and 1–100 dropdown options, up to 160 characters each.");
      return;
    }
    await onSave(clean, columns);
  }
  return (
    <Dialog open onOpenChange={(v) => !v && !saving && onClose()}>
      <DialogContent className="customize-dialog">
        <DialogHeader>
          <DialogTitle>{creating ? "Create project categories" : "Make this shot list yours"}</DialogTitle>
          <DialogDescription>
            Choose your table columns, edit dropdown choices, and add categories. All fields stay available in the shot
            editor.
          </DialogDescription>
        </DialogHeader>
        <Tabs defaultValue={creating && !project.fields.length ? "new" : "columns"}>
          <TabsList>
            <TabsTrigger value="columns">Columns & dropdowns</TabsTrigger>
            <TabsTrigger value="new">Add a category</TabsTrigger>
          </TabsList>
          <div className="customize-scroll">
            <TabsContent value="columns">
              <div className="column-presets">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setColumns(["references", "status", "priority"]);
                    setFields((fs) =>
                      fs.map((f) => ({ ...f, visible: ["size", "movement", "location"].includes(f.key) })),
                    );
                  }}
                >
                  Essentials
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setColumns(BASE_COLUMNS.map((c) => c.key));
                    setFields((fs) => fs.map((f) => ({ ...f, visible: true })));
                  }}
                >
                  Show all
                </Button>
                <span>Scene, shot #, and description always appear.</span>
              </div>
              <div className="column-grid">
                {BASE_COLUMNS.map((c) => (
                  <label className="column-toggle" key={c.key}>
                    <Checkbox
                      checked={columns.includes(c.key)}
                      onCheckedChange={(v) =>
                        setColumns((prev) => (v ? [...prev, c.key] : prev.filter((x) => x !== c.key)))
                      }
                    />
                    <span>{c.label}</span>
                  </label>
                ))}
              </div>
              {[...new Set(fields.map((f) => f.group))].map((g) => (
                <section key={g} className="category-group">
                  <h3>{g}</h3>
                  {fields
                    .filter((f) => f.group === g)
                    .map((f) => (
                      <div key={f.key}>
                        <div className="category-row">
                          <label className="column-toggle">
                            <Checkbox checked={f.visible} onCheckedChange={(v) => patch(f.key, { visible: !!v })} />
                            <span>{f.label}</span>
                          </label>
                          <span className="category-type">
                            {f.type === "select"
                              ? "Dropdown"
                              : f.type === "textarea"
                                ? "Notes"
                                : f.type === "number"
                                  ? "Number"
                                  : "Text"}
                          </span>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={"Edit " + f.label + " category"}
                            onClick={() => setEditKey(editKey === f.key ? null : f.key)}
                          >
                            <Pencil size={14} />
                          </Button>
                        </div>
                        {edited?.key === f.key && (
                          <div className="category-edit">
                            <FormField label="Category name">
                              <Input
                                aria-label="Category name"
                                value={f.label}
                                maxLength={80}
                                onChange={(e) => patch(f.key, { label: e.target.value })}
                              />
                            </FormField>
                            {f.type === "select" && (
                              <FormField label="Dropdown choices" hint="One choice per line.">
                                <Textarea
                                  aria-label={"Options for " + f.label}
                                  value={(f.options || []).join("\n")}
                                  onChange={(e) => patch(f.key, { options: e.target.value.split("\n") })}
                                  rows={5}
                                />
                              </FormField>
                            )}
                            {f.custom && (
                              <Button
                                variant="ghost"
                                className="danger-text"
                                onClick={() => {
                                  setFields((fs) => fs.filter((x) => x.key !== f.key));
                                  setEditKey(null);
                                }}
                              >
                                <Trash2 size={14} />
                                Remove category
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                </section>
              ))}
            </TabsContent>
            <TabsContent value="new">
              <div className="form-grid add-category-form">
                <FormField label="Category name" wide>
                  <Input
                    aria-label="New category name"
                    placeholder="e.g. Continuity notes or VFX"
                    value={newName}
                    maxLength={80}
                    onChange={(e) => setNewName(e.target.value)}
                  />
                </FormField>
                <FormField label="Field type">
                  <Choice
                    label="New category type"
                    value={
                      (
                        {
                          text: "Single-line text",
                          textarea: "Long notes",
                          select: "Dropdown",
                          number: "Number",
                        } as Record<string, string>
                      )[newType]
                    }
                    options={["Single-line text", "Long notes", "Dropdown", "Number"]}
                    onChange={(v) =>
                      setNewType(
                        (
                          {
                            "Single-line text": "text",
                            "Long notes": "textarea",
                            Dropdown: "select",
                            Number: "number",
                          } as Record<string, string>
                        )[v],
                      )
                    }
                  />
                </FormField>
                <FormField label="Section">
                  <Choice label="New category section" value={newGroup} options={GROUPS} onChange={setNewGroup} />
                </FormField>
                {newType === "select" && (
                  <FormField label="Dropdown options" wide hint="One option per line.">
                    <Textarea
                      aria-label="New dropdown options"
                      rows={5}
                      value={newOptions}
                      onChange={(e) => setNewOptions(e.target.value)}
                      placeholder={"Option one\nOption two"}
                    />
                  </FormField>
                )}
              </div>
              <Button variant="outline" onClick={add}>
                <Plus />
                Add category
              </Button>
              <p className="section-hint">
                New categories are added to this project. Start a new project with the current categories to reuse them.
              </p>
            </TabsContent>
          </div>
        </Tabs>
        {error && (
          <p className="editor-error" role="alert">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving}>
            {saving ? <Loader2 className="spin" /> : <Check />}
            {creating ? "Use these categories" : "Save customization"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ProjectDialog({
  mode,
  project,
  saving,
  onSave,
  onClose,
}: {
  mode: "new" | "edit" | "copy";
  project: Project | null;
  saving: boolean;
  onSave: (p: Project, teamAccountIds?: string[]) => Promise<void>;
  onClose: () => void;
}) {
  useProjectDraft();
  const [title, setTitle] = useState(
    mode === "edit" ? project?.title || "" : mode === "copy" ? (project?.title || "Shoot") + " — copy" : "",
  );
  const [client, setClient] = useState(mode === "edit" ? project?.client || "" : ""),
    [date, setDate] = useState(mode === "edit" ? project?.date || "" : ""),
    [brief, setBrief] = useState(mode === "edit" ? project?.brief || "" : ""),
    [categorySource, setCategorySource] = useState("Current project categories"),
    [error, setError] = useState("");
  const [production, setProduction] = useState(() =>
    mode === "edit" && project ? productionOf(project) : defaultProduction(),
  );
  const [teamAccountIds, setTeamAccountIds] = useState<string[]>([]);
  const [customCategories, setCustomCategories] = useState<{ fields: Field[]; columns: string[] } | null>(null);
  const [categoryEditor, setCategoryEditor] = useState<Project | null>(null);
  const chosenFields =
    categorySource === "Create custom categories"
      ? customCategories?.fields || []
      : categorySource === "Standard categories"
        ? FIELDS
        : project?.fields || FIELDS;
  const chosenColumns =
    categorySource === "Create custom categories"
      ? customCategories?.columns || DEFAULT_COLUMNS
      : categorySource === "Standard categories"
        ? DEFAULT_COLUMNS
        : project?.columns || DEFAULT_COLUMNS;
  function editCategories(empty = false) {
    const draft = blankProject(
      "New production categories",
      empty && !customCategories ? [] : empty ? customCategories!.fields : chosenFields,
    );
    draft.columns = empty ? customCategories?.columns || DEFAULT_COLUMNS : chosenColumns;
    setCategoryEditor(draft);
  }
  const pending = useRef<Project | null>(null);
  async function save() {
    if (!title.trim()) {
      setError("Give your project a name.");
      return;
    }
    let p: Project;
    if (mode === "edit" && project) p = { ...project, title: title.trim(), client, date, brief, production };
    else {
      p = blankProject(title.trim(), chosenFields);
      p.id = pending.current?.id || p.id;
      p.client = client;
      p.date = date;
      p.brief = brief;
      p.production = production;
      p.columns = chosenColumns;
      if (mode === "copy" && project)
        p.shots = project.shots.map((s) => ({
          ...structuredClone(s),
          id: uid(),
          status: "Planned",
          values: { ...s.values, takes: "" },
        }));
      pending.current = p;
    }
    await onSave(p, mode === "edit" ? undefined : teamAccountIds);
  }
  return (
    <>
      <Dialog open onOpenChange={(v) => !v && !saving && onClose()}>
        <DialogContent className="project-dialog">
          <DialogHeader>
            <DialogTitle>
              {mode === "edit" ? "Project details" : mode === "copy" ? "Copy a shot list" : "Start a production"}
            </DialogTitle>
            <DialogDescription>
              {mode === "copy"
                ? "Copy shots, image references, and shot categories into a new production. Crew, documents, schedules, and budgets start empty."
                : "Set the project details, production stage, and key dates."}
            </DialogDescription>
          </DialogHeader>
          <div className="project-dialog-scroll">
            <div className="form-grid">
              <FormField label="Project name" wide>
                <Input
                  aria-label="Project name"
                  placeholder="e.g. Campaign name — shoot day 01"
                  value={title}
                  maxLength={160}
                  onChange={(e) => setTitle(e.target.value)}
                  autoFocus
                />
              </FormField>
              <FormField label="Client / production">
                <Input
                  aria-label="Client or production"
                  value={client}
                  onChange={(e) => setClient(e.target.value)}
                  placeholder="Smooth Studios"
                />
              </FormField>
              <FormField label="Shoot date">
                <Input aria-label="Shoot date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </FormField>
              <FormField label="Production stage">
                <Choice
                  label="Production stage"
                  value={production.stage}
                  options={STAGES}
                  onChange={(v) => setProduction({ ...production, stage: v })}
                />
              </FormField>
              <FormField label="Delivery deadline">
                <Input
                  type="date"
                  aria-label="Production deadline"
                  value={production.due}
                  onChange={(e) => setProduction({ ...production, due: e.target.value })}
                />
              </FormField>
              <FormField label="Project notes" wide>
                <Textarea
                  aria-label="Project notes"
                  rows={3}
                  value={brief}
                  onChange={(e) => setBrief(e.target.value)}
                  placeholder="Concept, deliverables, or context for the shoot."
                />
              </FormField>
              {mode === "new" && (
                <FormField label="Category setup" wide>
                  <Choice
                    label="Category setup"
                    value={categorySource}
                    options={["Current project categories", "Standard categories", "Create custom categories"]}
                    onChange={(value) => {
                      if (value === "Create custom categories") editCategories(true);
                      else setCategorySource(value);
                    }}
                  />
                </FormField>
              )}
            </div>
            {mode === "new" && (
              <div className="create-category-summary">
                <div>
                  <strong>{chosenFields.length} shot-list categories</strong>
                  <p>
                    {categorySource === "Create custom categories"
                      ? "Your custom category setup."
                      : "Use this setup or customize it before creating the project."}
                  </p>
                  <div className="category-preview-tags">
                    {chosenFields.slice(0, 5).map((f) => (
                      <span key={f.key}>{f.label}</span>
                    ))}
                    {chosenFields.length > 5 && <span>+{chosenFields.length - 5} more</span>}
                  </div>
                </div>
                <Button type="button" variant="outline" onClick={() => editCategories()}>
                  <SlidersHorizontal size={16} />
                  {customCategories && categorySource === "Create custom categories"
                    ? "Edit categories"
                    : "Customize categories"}
                </Button>
              </div>
            )}
            <ModulePicker
              value={production.modules || []}
              onChange={(modules) => setProduction({ ...production, modules })}
              editing={mode === "edit"}
            />
            {mode !== "edit" && <TeamPicker value={teamAccountIds} onChange={setTeamAccountIds} />}
            <p className="section-hint">Schedules use your studio’s local time.</p>
            {error && (
              <p className="editor-error" role="alert">
                {error}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={saving} onClick={onClose}>
              Cancel
            </Button>
            <Button disabled={saving} onClick={save}>
              {saving && <Loader2 className="spin" />}
              {mode === "edit" ? "Save details" : mode === "copy" ? "Create copy" : "Create project"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {categoryEditor && (
        <CustomizeDialog
          creating
          project={categoryEditor}
          saving={false}
          onClose={() => setCategoryEditor(null)}
          onSave={async (fields, columns) => {
            setCustomCategories({ fields, columns });
            setCategorySource("Create custom categories");
            setCategoryEditor(null);
          }}
        />
      )}
    </>
  );
}
