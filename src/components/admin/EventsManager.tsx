"use client";

import { useEffect, useState, type ReactNode } from "react";
import Image from "next/image";
import {
  Plus,
  Pencil,
  Trash2,
  ChevronUp,
  ChevronDown,
  Save,
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Upload,
  Eye,
  EyeOff,
  Linkedin,
  CalendarDays,
  ImageIcon,
} from "lucide-react";
import { RichTextEditor } from "@/components/admin/RichTextEditor";
import { isValidLinkedInUrl } from "@/lib/utils";
import type { EventItem } from "@/lib/types";

/**
 * Admin → Events manager.
 *
 * Lists every event (published and unpublished), with inline add, edit,
 * delete (with confirmation), reorder (move up/down), and publish/unpublish
 * controls. Supports 1–2 images per event uploaded to Supabase Storage via
 * /api/admin/events/upload; all CRUD goes through the admin API.
 */

type Message = { tone: "ok" | "error"; text: string } | null;

interface FormState {
  title: string;
  description: string;
  image1Url: string;
  image1Alt: string;
  image2Url: string;
  image2Alt: string;
  linkedinUrl: string;
  isPublished: boolean;
}

const EMPTY_FORM: FormState = {
  title: "",
  description: "",
  image1Url: "",
  image1Alt: "",
  image2Url: "",
  image2Alt: "",
  linkedinUrl: "",
  isPublished: false,
};

const ACCEPT = "image/jpeg,image/png,image/webp";

export function EventsManager() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<"add" | "edit" | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<1 | 2 | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/admin/events");
        if (!active) return;
        if (res.ok) {
          const data = await res.json();
          setEvents(data.events ?? []);
        } else {
          setError("Could not load events.");
        }
      } catch {
        if (active) setError("Could not load events.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  /* ------------------------------- fetch -------------------------------- */

  async function refreshEvents() {
    const res = await fetch("/api/admin/events");
    if (res.ok) {
      const data = await res.json();
      setEvents(data.events ?? []);
    }
  }

  /* ------------------------------- upload ------------------------------- */

  async function handleUpload(
    slot: 1 | 2,
    e: React.ChangeEvent<HTMLInputElement>,
  ) {
    const file = e.target.files?.[0];
    // Reset input so re-selecting the same file still fires onChange.
    e.target.value = "";
    if (!file) return;

    setUploadingSlot(slot);
    setMessage(null);

    const fd = new FormData();
    fd.append("file", file);
    fd.append("eventTitle", form.title || "event");

    try {
      const res = await fetch("/api/admin/events/upload", {
        method: "POST",
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ tone: "error", text: data.error || "Upload failed." });
        return;
      }
      set(slot === 1 ? "image1Url" : "image2Url", data.imageUrl);
      setMessage({ tone: "ok", text: `Image ${slot} uploaded.` });
    } catch {
      setMessage({
        tone: "error",
        text: "Upload failed — check your connection.",
      });
    } finally {
      setUploadingSlot(null);
    }
  }

  /* -------------------------------- save -------------------------------- */

  function startAdd() {
    setEditing("add");
    setEditId(null);
    setForm(EMPTY_FORM);
    setMessage(null);
  }

  function startEdit(ev: EventItem) {
    setEditing("edit");
    setEditId(ev.id);
    setForm({
      title: ev.title,
      description: ev.description,
      image1Url: ev.image1Url,
      image1Alt: ev.image1Alt,
      image2Url: ev.image2Url,
      image2Alt: ev.image2Alt,
      linkedinUrl: ev.linkedinUrl,
      isPublished: ev.isPublished,
    });
    setMessage(null);
  }

  function cancelEdit() {
    setEditing(null);
    setEditId(null);
    setForm(EMPTY_FORM);
    setMessage(null);
  }

  async function save() {
    if (!form.title.trim()) {
      setMessage({ tone: "error", text: "Event title is required." });
      return;
    }
    const trimmedLinkedin = form.linkedinUrl.trim();
    if (trimmedLinkedin && !isValidLinkedInUrl(trimmedLinkedin)) {
      setMessage({
        tone: "error",
        text: "LinkedIn URL must be a valid https://linkedin.com/… address.",
      });
      return;
    }

    setSaving(true);
    setMessage(null);

    try {
      const isEdit = editing === "edit" && editId;
      const url = isEdit ? `/api/admin/events/${editId}` : "/api/admin/events";
      const method = isEdit ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setMessage({
          tone: "error",
          text: data.error || "Could not save the event.",
        });
        return;
      }

      await refreshEvents();

      setMessage({
        tone: "ok",
        text: isEdit ? "Event updated." : "Event created.",
      });
      cancelEdit();
    } catch {
      setMessage({ tone: "error", text: "Network error — nothing was saved." });
    } finally {
      setSaving(false);
    }
  }

  /* ------------------------------- actions ------------------------------ */

  async function deleteEvent(ev: EventItem) {
    if (
      !window.confirm(
        `Delete "${ev.title}"? This removes the event and its uploaded images permanently.`,
      )
    )
      return;

    setBusy(true);
    try {
      const res = await fetch(`/api/admin/events/${ev.id}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({
          tone: "error",
          text: data.error || "Could not delete the event.",
        });
        return;
      }
      if (data.events) setEvents(data.events);
      else await refreshEvents();
      setMessage({ tone: "ok", text: "Event deleted." });
    } catch {
      setMessage({
        tone: "error",
        text: "Network error — nothing was deleted.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function moveEvent(id: string, direction: "up" | "down") {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/events/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: direction === "up" ? "moveUp" : "moveDown",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.events) {
        setEvents(data.events);
      } else {
        await refreshEvents();
      }
    } catch {
      setMessage({ tone: "error", text: "Could not reorder events." });
    } finally {
      setBusy(false);
    }
  }

  async function togglePublish(ev: EventItem) {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/events/${ev.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: ev.isPublished ? "unpublish" : "publish",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        await refreshEvents();
      } else {
        setMessage({
          tone: "error",
          text: data.error || "Could not change the publication status.",
        });
      }
    } catch {
      setMessage({ tone: "error", text: "Network error." });
    } finally {
      setBusy(false);
    }
  }

  /* -------------------------------- render ------------------------------ */

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-muted">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        Loading events…
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-serif text-h2 text-charcoal">Events</h1>
          <p className="mt-1 max-w-2xl text-[0.9rem] leading-relaxed text-muted">
            Manage the events shown on the public Events page. Published events
            appear in the order shown here.
          </p>
        </div>
        {editing === null && (
          <button
            type="button"
            onClick={startAdd}
            className="inline-flex items-center justify-center gap-2 border border-charcoal bg-charcoal px-5 py-2.5 font-sans text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-ivory transition-colors hover:border-gold-deep hover:bg-gold-deep"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add event
          </button>
        )}
      </div>

      {error && (
        <p className="mt-6 border border-red-200 bg-red-50 p-4 text-[0.9rem] text-red-800">
          {error}
        </p>
      )}

      {message && <MessageBanner message={message} />}

      {/* Editor form (add / edit) */}
      {editing !== null && (
        <EditorForm
          mode={editing}
          form={form}
          set={set}
          saving={saving}
          uploadingSlot={uploadingSlot}
          onUpload={handleUpload}
          onSave={save}
          onCancel={cancelEdit}
        />
      )}

      {/* Event list */}
      {editing === null && (
        <>
          {events.length === 0 ? (
            <div className="mt-8 border border-line bg-paper p-12 text-center">
              <CalendarDays
                className="mx-auto h-8 w-8 text-gold/60"
                aria-hidden="true"
              />
              <p className="mt-4 font-serif text-h4 text-charcoal">
                No events yet
              </p>
              <p className="mt-2 text-[0.9rem] text-muted">
                Click &ldquo;Add event&rdquo; to create the first one.
              </p>
            </div>
          ) : (
            <div className="mt-8 overflow-hidden border border-line bg-paper">
              {/* Table (desktop) */}
              <table className="hidden w-full text-left md:table">
                <thead>
                  <tr className="border-b border-line bg-beige/40 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted">
                    <th className="px-5 py-3">Event</th>
                    <th className="px-5 py-3">Images</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {events.map((ev, i) => {
                    const thumb = ev.image1Url || ev.image2Url;
                    const imageCount = [ev.image1Url, ev.image2Url].filter(
                      Boolean,
                    ).length;
                    return (
                      <tr
                        key={ev.id}
                        className="align-middle transition-colors hover:bg-beige/20"
                      >
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-4">
                            <div className="h-14 w-20 shrink-0 overflow-hidden bg-beige">
                              {thumb ? (
                                <Image
                                  src={thumb}
                                  alt={ev.image1Alt || ev.title}
                                  width={80}
                                  height={56}
                                  className="h-full w-full object-cover"
                                  unoptimized
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-gold-deep/40">
                                  <CalendarDays
                                    className="h-5 w-5"
                                    aria-hidden="true"
                                  />
                                </div>
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate font-medium text-charcoal">
                                {ev.title}
                              </p>
                              {ev.linkedinUrl && (
                                <a
                                  href={ev.linkedinUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="mt-0.5 inline-flex items-center gap-1 text-[0.72rem] text-gold-deep hover:underline"
                                >
                                  <Linkedin
                                    className="h-3 w-3"
                                    aria-hidden="true"
                                  />
                                  LinkedIn post
                                </a>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4 text-[0.82rem] text-muted">
                          {imageCount} / 2
                        </td>
                        <td className="px-5 py-4">
                          <span
                            className={`inline-block border px-2.5 py-1 text-[0.68rem] font-medium uppercase tracking-wide ${
                              ev.isPublished
                                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                : "border-amber-200 bg-amber-50 text-amber-800"
                            }`}
                          >
                            {ev.isPublished ? "published" : "unpublished"}
                          </span>
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex items-center justify-end gap-1">
                            <RowBtn
                              label="Move up"
                              disabled={busy || i === 0}
                              onClick={() => moveEvent(ev.id, "up")}
                            >
                              <ChevronUp
                                className="h-4 w-4"
                                aria-hidden="true"
                              />
                            </RowBtn>
                            <RowBtn
                              label="Move down"
                              disabled={busy || i === events.length - 1}
                              onClick={() => moveEvent(ev.id, "down")}
                            >
                              <ChevronDown
                                className="h-4 w-4"
                                aria-hidden="true"
                              />
                            </RowBtn>
                            <RowBtn
                              label={ev.isPublished ? "Unpublish" : "Publish"}
                              tone={ev.isPublished ? "ok" : "neutral"}
                              disabled={busy}
                              onClick={() => togglePublish(ev)}
                            >
                              {ev.isPublished ? (
                                <EyeOff
                                  className="h-4 w-4"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Eye className="h-4 w-4" aria-hidden="true" />
                              )}
                            </RowBtn>
                            <RowBtn
                              label="Edit event"
                              disabled={busy}
                              onClick={() => startEdit(ev)}
                            >
                              <Pencil className="h-4 w-4" aria-hidden="true" />
                            </RowBtn>
                            <RowBtn
                              label="Delete event"
                              tone="danger"
                              disabled={busy}
                              onClick={() => deleteEvent(ev)}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </RowBtn>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {/* Cards (mobile) */}
              <ul className="divide-y divide-line md:hidden">
                {events.map((ev, i) => {
                  const thumb = ev.image1Url || ev.image2Url;
                  return (
                    <li key={ev.id} className="p-5">
                      <div className="flex items-start gap-3">
                        <div className="h-14 w-20 shrink-0 overflow-hidden bg-beige">
                          {thumb ? (
                            <Image
                              src={thumb}
                              alt={ev.image1Alt || ev.title}
                              width={80}
                              height={56}
                              className="h-full w-full object-cover"
                              unoptimized
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-gold-deep/40">
                              <CalendarDays
                                className="h-5 w-5"
                                aria-hidden="true"
                              />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-charcoal">
                            {ev.title}
                          </p>
                          <span
                            className={`mt-1.5 inline-block border px-2 py-0.5 text-[0.66rem] uppercase tracking-wide ${
                              ev.isPublished
                                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                : "border-amber-200 bg-amber-50 text-amber-800"
                            }`}
                          >
                            {ev.isPublished ? "published" : "unpublished"}
                          </span>
                        </div>
                      </div>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <RowBtn
                          label="Move up"
                          disabled={busy || i === 0}
                          onClick={() => moveEvent(ev.id, "up")}
                        >
                          <ChevronUp className="h-4 w-4" aria-hidden="true" />
                        </RowBtn>
                        <RowBtn
                          label="Move down"
                          disabled={busy || i === events.length - 1}
                          onClick={() => moveEvent(ev.id, "down")}
                        >
                          <ChevronDown className="h-4 w-4" aria-hidden="true" />
                        </RowBtn>
                        <RowBtn
                          label={ev.isPublished ? "Unpublish" : "Publish"}
                          disabled={busy}
                          onClick={() => togglePublish(ev)}
                        >
                          {ev.isPublished ? (
                            <EyeOff className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          )}
                        </RowBtn>
                        <RowBtn
                          label="Edit event"
                          disabled={busy}
                          onClick={() => startEdit(ev)}
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </RowBtn>
                        <RowBtn
                          label="Delete event"
                          tone="danger"
                          disabled={busy}
                          onClick={() => deleteEvent(ev)}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </RowBtn>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          <p className="mt-4 text-[0.78rem] leading-relaxed text-muted">
            Published events appear on the{" "}
            <a
              href="/events"
              target="_blank"
              rel="noopener noreferrer"
              className="text-gold-deep underline underline-offset-2"
            >
              /events
            </a>{" "}
            page in the order shown above. Unpublished events are hidden from
            the public site.
          </p>
        </>
      )}
    </div>
  );
}

/* ============================ Editor Form ================================ */

function EditorForm({
  mode,
  form,
  set,
  saving,
  uploadingSlot,
  onUpload,
  onSave,
  onCancel,
}: {
  mode: "add" | "edit";
  form: FormState;
  set: <K extends keyof FormState>(key: K, value: FormState[K]) => void;
  saving: boolean;
  uploadingSlot: 1 | 2 | null;
  onUpload: (slot: 1 | 2, e: React.ChangeEvent<HTMLInputElement>) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="mt-8 border border-line bg-paper p-6 md:p-8">
      <div className="flex items-center justify-between">
        <h2 className="font-serif text-h4 text-charcoal">
          {mode === "add" ? "Add event" : "Edit event"}
        </h2>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex h-8 w-8 items-center justify-center text-muted transition-colors hover:text-charcoal"
          aria-label="Cancel"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-3">
        {/* Main fields */}
        <div className="space-y-6 lg:col-span-2">
          <Field label="Event title" required>
            <input
              type="text"
              value={form.title}
              onChange={(e) => set("title", e.target.value)}
              placeholder="e.g. Stories in the Courtyard — Mumbai"
              className={inputCls()}
            />
          </Field>

          <Field
            label="Event description"
            hint="Shown on the public Events page. Editable rich text."
          >
            <RichTextEditor
              value={form.description}
              onChange={(html) => set("description", html)}
            />
          </Field>

          <Field
            label="LinkedIn post URL"
            hint="Optional. If provided, a 'View Event on LinkedIn' button appears on the event card."
          >
            <input
              type="url"
              value={form.linkedinUrl}
              onChange={(e) => set("linkedinUrl", e.target.value)}
              placeholder="https://www.linkedin.com/posts/…"
              className={inputCls()}
            />
          </Field>
        </div>

        {/* Sidebar: 2 image slots + publish */}
        <div className="space-y-6">
          <ImageSlot
            slot={1}
            imageUrl={form.image1Url}
            imageAlt={form.image1Alt}
            eventTitle={form.title}
            uploading={uploadingSlot === 1}
            onUpload={(e) => onUpload(1, e)}
            onAltChange={(v) => set("image1Alt", v)}
            onRemove={() => {
              set("image1Url", "");
              set("image1Alt", "");
            }}
          />

          <ImageSlot
            slot={2}
            imageUrl={form.image2Url}
            imageAlt={form.image2Alt}
            eventTitle={form.title}
            uploading={uploadingSlot === 2}
            onUpload={(e) => onUpload(2, e)}
            onAltChange={(v) => set("image2Alt", v)}
            onRemove={() => {
              set("image2Url", "");
              set("image2Alt", "");
            }}
          />

          <label className="flex cursor-pointer items-start gap-3 border border-line bg-beige/30 p-5">
            <input
              type="checkbox"
              checked={form.isPublished}
              onChange={(e) => set("isPublished", e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#B6955B]"
            />
            <span>
              <span className="block font-sans text-[0.82rem] font-semibold text-charcoal">
                Published
              </span>
              <span className="mt-0.5 block text-[0.8rem] leading-relaxed text-muted">
                While unchecked, this event is hidden from the public Events
                page.
              </span>
            </span>
          </label>
        </div>
      </div>

      {/* Action buttons */}
      <div className="mt-8 flex items-center justify-end gap-3 border-t border-line pt-6">
        <button
          type="button"
          onClick={onCancel}
          className="border border-line bg-paper px-5 py-2.5 font-sans text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-charcoal transition-colors hover:border-gold hover:text-gold-deep"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={saving || uploadingSlot !== null}
          onClick={onSave}
          className="inline-flex items-center gap-2 border border-charcoal bg-charcoal px-5 py-2.5 font-sans text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-ivory transition-colors hover:border-gold-deep hover:bg-gold-deep disabled:opacity-50"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="h-4 w-4" aria-hidden="true" />
          )}
          {mode === "add" ? "Create event" : "Save changes"}
        </button>
      </div>
    </div>
  );
}

function ImageSlot({
  slot,
  imageUrl,
  imageAlt,
  eventTitle,
  uploading,
  onUpload,
  onAltChange,
  onRemove,
}: {
  slot: 1 | 2;
  imageUrl: string;
  imageAlt: string;
  eventTitle: string;
  uploading: boolean;
  onUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onAltChange: (value: string) => void;
  onRemove: () => void;
}) {
  return (
    <section className="border border-line bg-paper p-5">
      <h3 className="font-sans text-[0.72rem] font-semibold uppercase tracking-[0.12em] text-charcoal">
        Event image {slot} {slot === 2 && <span className="text-muted">(optional)</span>}
      </h3>
      <div className="relative mt-4 aspect-[16/10] w-full overflow-hidden border border-line bg-beige">
        {imageUrl ? (
          <Image
            src={imageUrl}
            alt={imageAlt || `${eventTitle || "Event"} — image ${slot}`}
            fill
            sizes="320px"
            className="object-cover"
            unoptimized
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-gold-deep/45">
            <ImageIcon className="h-6 w-6" aria-hidden="true" />
            <span className="font-sans text-[0.7rem] uppercase tracking-wider text-muted">
              No image {slot}
            </span>
          </div>
        )}
      </div>

      <div className="mt-4 space-y-2">
        <label className="inline-flex w-full cursor-pointer items-center justify-center gap-2 border border-line bg-paper px-4 py-2.5 text-[0.72rem] font-medium text-charcoal transition-colors hover:border-gold hover:text-gold-deep">
          {uploading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {imageUrl ? `Replace image ${slot}` : `Upload image ${slot}`}
          <input
            type="file"
            accept={ACCEPT}
            onChange={onUpload}
            disabled={uploading}
            className="sr-only"
          />
        </label>

        {imageUrl && (
          <button
            type="button"
            onClick={onRemove}
            className="w-full text-center text-[0.72rem] text-muted underline underline-offset-2 hover:text-red-600"
          >
            Remove image {slot}
          </button>
        )}
      </div>

      {imageUrl && (
        <div className="mt-3">
          <label className="block font-sans text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-muted">
            Alt text
          </label>
          <input
            type="text"
            value={imageAlt}
            onChange={(e) => onAltChange(e.target.value)}
            placeholder={`${eventTitle || "Event"} photograph ${slot}`}
            className={inputCls()}
          />
        </div>
      )}
    </section>
  );
}

/* ============================ Helpers ==================================== */

function inputCls() {
  return "mt-1.5 w-full border border-line bg-ivory px-3 py-2.5 text-[0.9rem] text-charcoal focus:border-gold focus:outline-none";
}

function Field({
  label,
  hint,
  required,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div>
      <label className="block font-sans text-[0.72rem] font-semibold uppercase tracking-[0.12em] text-charcoal">
        {label}
        {required && <span className="ml-1 text-gold-deep">*</span>}
      </label>
      {children}
      {hint && <p className="mt-1.5 text-[0.78rem] text-muted">{hint}</p>}
    </div>
  );
}

function MessageBanner({ message }: { message: NonNullable<Message> }) {
  const tones = {
    ok: "border-emerald-200 bg-emerald-50 text-emerald-800",
    error: "border-red-200 bg-red-50 text-red-700",
  } as const;
  return (
    <p
      role="status"
      className={`mt-4 flex items-start gap-2 border p-3 text-[0.84rem] leading-relaxed ${tones[message.tone]}`}
    >
      {message.tone === "ok" ? (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      ) : (
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      )}
      {message.text}
    </p>
  );
}

function RowBtn({
  label,
  onClick,
  disabled,
  tone = "neutral",
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  tone?: "neutral" | "ok" | "danger";
  children: ReactNode;
}) {
  const tones = {
    neutral:
      "border-line text-charcoal-soft hover:border-gold hover:text-gold-deep",
    ok: "border-emerald-200 text-emerald-700 hover:border-emerald-400",
    danger: "border-line text-red-600 hover:border-red-300",
  } as const;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={`inline-flex h-8 w-8 items-center justify-center border bg-paper transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${tones[tone]}`}
    >
      {children}
    </button>
  );
}
