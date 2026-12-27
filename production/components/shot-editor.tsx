"use client";

import { useEffect, useRef, useState } from "react";
import { Trash2, Check, X, Upload, Loader2, Expand } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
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
import { toast } from "sonner";
import { errorText, Choice, FormField } from "@/components/production-ui";
import { uploadReference } from "@/lib/uploads";
import { useProjectDraft } from "@/components/project-collaboration";
import { GROUPS, PRIORITY, STATUS, type Field, type Reference, type Shot } from "@/lib/shot-list";
import { ReferenceImage } from "@/components/reference-image";

export function ShotEditor({
  initial,
  initialTab,
  canEdit,
  projectId,
  fields,
  saving,
  onSave,
  onClose,
}: {
  initial: Shot;
  initialTab: string;
  canEdit: boolean;
  projectId?: string;
  fields: Field[];
  saving: boolean;
  onSave: (s: Shot) => Promise<boolean>;
  onClose: () => void;
}) {
  useProjectDraft();
  const [shot, setShot] = useState(initial),
    [tab, setTab] = useState(initialTab),
    [uploading, setUploading] = useState(false),
    [dragging, setDragging] = useState(false),
    [discard, setDiscard] = useState(false),
    [expanded, setExpanded] = useState<Reference | null>(null),
    [localError, setLocalError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const uploadLock = useRef(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [orderInput, setOrderInput] = useState(String(initial.order));
  const dirty = JSON.stringify(shot) !== JSON.stringify(initial) || orderInput !== String(initial.order);
  useEffect(() => {
    const prevent = (e: BeforeUnloadEvent) => {
      if (dirty || uploading) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", prevent);
    return () => window.removeEventListener("beforeunload", prevent);
  }, [dirty, uploading]);
  function close() {
    if (saving || uploading) return;
    if (dirty) setDiscard(true);
    else onClose();
  }
  function set<K extends keyof Shot>(key: K, value: Shot[K]) {
    setShot((s) => ({ ...s, [key]: value }));
  }
  function renderFields(group: string) {
    return fields
      .filter((f) => f.group === group)
      .map((f) => (
        <FormField key={f.key} label={f.label} wide={f.type === "textarea"}>
          {f.type === "select" ? (
            <Choice
              label={f.label}
              value={shot.values[f.key] || ""}
              options={f.options || []}
              empty="Not set"
              onChange={(v) => setShot((s) => ({ ...s, values: { ...s.values, [f.key]: v } }))}
            />
          ) : f.type === "textarea" ? (
            <Textarea
              aria-label={f.label}
              value={shot.values[f.key] || ""}
              onChange={(e) => setShot((s) => ({ ...s, values: { ...s.values, [f.key]: e.target.value } }))}
              rows={3}
            />
          ) : (
            <Input
              type={f.type === "number" ? "number" : "text"}
              aria-label={f.label}
              value={shot.values[f.key] || ""}
              onChange={(e) => setShot((s) => ({ ...s, values: { ...s.values, [f.key]: e.target.value } }))}
            />
          )}
        </FormField>
      ));
  }
  async function upload(files: FileList | File[]) {
    if (!canEdit || uploadLock.current) return;
    uploadLock.current = true;
    setUploading(true);
    setLocalError("");
    const remaining = 8 - shot.references.length;
    const selected = Array.from(files).slice(0, remaining);
    if (files.length > remaining) toast.info("A shot can hold up to 8 images.");
    const failures: string[] = [];
    try {
      for (const file of selected) {
        try {
          const image = await uploadReference(file, projectId, setUploadProgress);
          setShot((s) => ({ ...s, references: [...s.references, image] }));
        } catch (e) {
          failures.push(file.name + ": " + errorText(e));
        }
      }
    } finally {
      setUploading(false);
      uploadLock.current = false;
      if (fileInput.current) fileInput.current.value = "";
    }
    if (failures.length) {
      setLocalError(failures.join("\n"));
      toast.error(failures[0]);
    }
  }

  async function save() {
    if (!canEdit) return;
    if (!shot.scene.trim() || !shot.number.trim()) {
      setLocalError("Add a scene and shot number.");
      return;
    }
    const order = Number(orderInput.trim());
    if (!/^\d+$/.test(orderInput.trim()) || !Number.isSafeInteger(order) || order < 1 || order > 100000) {
      setLocalError("Enter a whole shooting order from 1 to 100,000.");
      setTab("schedule");
      return;
    }
    setLocalError("");
    const ok = await onSave({ ...shot, order, scene: shot.scene.trim(), number: shot.number.trim() });
    if (ok) onClose();
  }
  return (
    <>
      <Sheet open onOpenChange={(v) => !v && !expanded && !discard && close()}>
        <SheetContent
          className="shot-editor"
          showCloseButton={false}
          onInteractOutside={(e) => {
            e.preventDefault();
            if (!expanded && !discard) close();
          }}
          onEscapeKeyDown={(e) => {
            if (!expanded && !discard) {
              e.preventDefault();
              close();
            }
          }}
        >
          <SheetHeader className="editor-header">
            <div>
              <span className="eyebrow">SHOT DETAILS</span>
              <SheetTitle>
                Scene {shot.scene || "—"} <span className="muted">/</span> Shot {shot.number || "—"}
              </SheetTitle>
              <SheetDescription>
                {canEdit
                  ? "Plan the frame. Keep every detail together."
                  : "View the framing, production notes, and reference images."}
              </SheetDescription>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={close}
              disabled={saving || uploading}
              aria-label="Close shot editor"
            >
              <X />
            </Button>
          </SheetHeader>
          <Tabs value={tab} onValueChange={setTab} className="editor-tabs">
            <TabsList className="editor-tab-list">
              <TabsTrigger value="details">Framing</TabsTrigger>
              <TabsTrigger value="production">Production</TabsTrigger>
              <TabsTrigger value="schedule">Schedule & takes</TabsTrigger>
              <TabsTrigger value="images">
                Images <span className="tab-count">{shot.references.length}</span>
              </TabsTrigger>
            </TabsList>
            <div className="editor-scroll">
              <TabsContent value="details">
                <fieldset className="view-only-fields" disabled={!canEdit || saving}>
                  <div className="form-grid">
                    <FormField label="Scene #">
                      <Input
                        aria-label="Scene number"
                        value={shot.scene}
                        onChange={(e) => set("scene", e.target.value)}
                        placeholder="1"
                      />
                    </FormField>
                    <FormField
                      label="Shot #"
                      hint="Moves this shot and renumbers the scene on save. Numbers beyond the last position place it at the end."
                    >
                      <Input
                        inputMode="numeric"
                        aria-label="Shot number"
                        value={shot.number}
                        onChange={(e) => set("number", e.target.value)}
                        placeholder="1"
                      />
                    </FormField>
                    <FormField label="Description / action" wide>
                      <Textarea
                        aria-label="Shot description"
                        value={shot.description}
                        onChange={(e) => set("description", e.target.value)}
                        rows={4}
                        placeholder="What happens in this shot?"
                      />
                    </FormField>
                  </div>
                  <h3 className="form-section-title">Framing & movement</h3>
                  <p className="section-hint">
                    Size is the framing. Angle is camera height. Direction is your position around the subject.
                  </p>
                  <div className="form-grid">{renderFields(GROUPS[0])}</div>
                  {fields.some((f) => !GROUPS.includes(f.group)) && (
                    <>
                      <h3 className="form-section-title">Custom details</h3>
                      <div className="form-grid">
                        {[...new Set(fields.filter((f) => !GROUPS.includes(f.group)).map((f) => f.group))].map((g) => (
                          <div className="contents" key={g}>
                            {renderFields(g)}
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </fieldset>
              </TabsContent>
              <TabsContent value="production">
                <fieldset className="view-only-fields" disabled={!canEdit || saving}>
                  <h3 className="form-section-title first">Production details</h3>
                  <div className="form-grid">{renderFields(GROUPS[1])}</div>
                  <h3 className="form-section-title">Lighting & sound</h3>
                  <div className="form-grid">{renderFields(GROUPS[2])}</div>
                </fieldset>
              </TabsContent>
              <TabsContent value="schedule">
                <fieldset className="view-only-fields" disabled={!canEdit || saving}>
                  <h3 className="form-section-title first">Schedule & progress</h3>
                  <div className="form-grid">
                    <FormField
                      label="Shooting Order"
                      hint="Moves this shot to that position and shifts the other shots. Numbers beyond the last position go at the end."
                    >
                      <Input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        aria-label="Shooting order"
                        value={orderInput}
                        onChange={(e) => setOrderInput(e.target.value)}
                        disabled={saving}
                      />
                    </FormField>
                    <FormField label="Estimated setup (minutes)" hint="Lighting, gear, and talent preparation.">
                      <Input
                        type="number"
                        min="0"
                        max="10000"
                        aria-label="Estimated setup in minutes"
                        value={shot.setup}
                        onChange={(e) => set("setup", Math.max(0, Number(e.target.value) || 0))}
                      />
                    </FormField>
                    <FormField label="Shot duration (seconds)" hint="Estimated screen time in the finished edit.">
                      <Input
                        type="number"
                        min="0"
                        max="100000"
                        aria-label="Shot duration in seconds"
                        value={shot.duration}
                        onChange={(e) => set("duration", Math.max(0, Number(e.target.value) || 0))}
                      />
                    </FormField>
                    <FormField label="Priority">
                      <Choice
                        label="Shot priority"
                        value={shot.priority}
                        options={PRIORITY}
                        onChange={(v) => set("priority", v)}
                      />
                    </FormField>
                    <FormField label="Completion status">
                      <Choice
                        label="Shot status"
                        value={shot.status}
                        options={STATUS}
                        onChange={(v) => set("status", v)}
                      />
                    </FormField>
                  </div>
                  <h3 className="form-section-title">On-set notes</h3>
                  <div className="form-grid">{renderFields(GROUPS[3])}</div>
                </fieldset>
              </TabsContent>
              <TabsContent value="images">
                <h3 className="form-section-title first">Reference images</h3>
                <p className="section-hint">
                  {canEdit
                    ? "Add storyboards, inspiration, or frame grabs. The first image is the cover in both views."
                    : "Storyboards, inspiration, and frame grabs for this shot."}
                </p>
                {canEdit && (
                  <>
                    <input
                      ref={fileInput}
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      className="sr-only"
                      aria-label="Upload reference images"
                      onChange={(e) => e.target.files && upload(e.target.files)}
                      disabled={uploading || shot.references.length >= 8}
                    />
                    <button
                      className={"upload-zone " + (dragging ? "is-dragging" : "")}
                      disabled={uploading || shot.references.length >= 8}
                      onClick={() => fileInput.current?.click()}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragging(true);
                      }}
                      onDragLeave={() => setDragging(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragging(false);
                        if (!uploading && shot.references.length < 8) upload(e.dataTransfer.files);
                      }}
                    >
                      {uploading ? <Loader2 className="spin" /> : <Upload />}
                      <strong>
                        {uploading
                          ? "Uploading " + uploadProgress + "%…"
                          : shot.references.length >= 8
                            ? "8 images added"
                            : "Drop images here or click to upload"}
                      </strong>
                      <span>JPG, PNG, WebP, GIF · Up to 12 MB each · Original quality · 8 per shot</span>
                    </button>
                  </>
                )}
                <div className="reference-gallery">
                  {shot.references.map((r, i) => (
                    <div className="reference-card" key={r.id}>
                      <button
                        className="reference-preview"
                        onClick={() => setExpanded(r)}
                        aria-label={"Enlarge " + r.name}
                      >
                        <ReferenceImage image={r} />
                        <Expand size={16} />
                        {i === 0 && <span>Cover</span>}
                      </button>
                      <div className="reference-details">
                        <span className="reference-name">{r.name}</span>
                        <Input
                          readOnly={!canEdit}
                          aria-label={"Caption for " + r.name}
                          placeholder="Add image notes…"
                          value={r.caption}
                          onChange={(e) =>
                            set(
                              "references",
                              shot.references.map((x) => (x.id === r.id ? { ...x, caption: e.target.value } : x)),
                            )
                          }
                        />
                        {canEdit && (
                          <div className="reference-actions">
                            {i > 0 && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => set("references", [r, ...shot.references.filter((x) => x.id !== r.id)])}
                              >
                                Make cover
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                set(
                                  "references",
                                  shot.references.filter((x) => x.id !== r.id),
                                )
                              }
                              aria-label={"Remove " + r.name}
                            >
                              <Trash2 size={14} />
                              Remove
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </TabsContent>
            </div>
          </Tabs>
          {localError && (
            <p className="editor-error" role="alert">
              {localError}
            </p>
          )}
          <div className="editor-footer">
            <span>
              {!canEdit
                ? "View only"
                : uploading
                  ? "Keep this open until uploads finish."
                  : dirty
                    ? "Changes ready to save"
                    : "Edit any field to customize this shot."}
            </span>
            <div>
              <Button variant="outline" onClick={close} disabled={saving || uploading}>
                {canEdit ? "Cancel" : "Close"}
              </Button>
              {canEdit && (
                <Button onClick={save} disabled={saving || uploading}>
                  {saving ? <Loader2 className="spin" /> : <Check />}Save shot
                </Button>
              )}
            </div>
          </div>
        </SheetContent>
      </Sheet>
      <AlertDialog open={discard} onOpenChange={setDiscard}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
            <AlertDialogDescription>Your changes to this shot have not been saved.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction onClick={onClose}>Discard changes</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Dialog open={!!expanded} onOpenChange={(v) => !v && setExpanded(null)}>
        <DialogContent className="image-dialog">
          <DialogHeader>
            <DialogTitle>{expanded?.name}</DialogTitle>
            <DialogDescription>{expanded?.caption || "Shot reference image"}</DialogDescription>
          </DialogHeader>
          {expanded && <ReferenceImage image={expanded} className="expanded-image" />}
        </DialogContent>
      </Dialog>
    </>
  );
}
