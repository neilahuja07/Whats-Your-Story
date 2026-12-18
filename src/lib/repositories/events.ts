import { uid, nowIso } from "@/lib/utils";
import {
  createSupabasePublicClient,
  createSupabaseServerClient,
} from "@/lib/supabase/server";
import type { EventItem } from "@/lib/types";

/**
 * Events repository — backed by Supabase (table `events`).
 *
 * Public reads use the ANON client; only published events (is_published=true)
 * are returned via Row Level Security. Admin writes use the signed-in
 * administrator's session and require the admin allowlist.
 *
 * Column mapping (Supabase column ← app field):
 *   title         ← title
 *   description   ← description  (rich text HTML)
 *   image_1_url   ← image1Url
 *   image_1_alt   ← image1Alt
 *   image_2_url   ← image2Url
 *   image_2_alt   ← image2Alt
 *   linkedin_url  ← linkedinUrl
 *   display_order ← displayOrder
 *   is_published  ← isPublished
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

function log(label: string, error: unknown): void {
  if (error) console.error(`[events] ${label}:`, error);
}

type PostgrestErrorLike = { message?: string };

function eventWriteError(verb: string, error: PostgrestErrorLike): Error {
  const message = error?.message ?? "unknown error";
  if (/could not find the table|does not exist|schema cache/i.test(message)) {
    return new Error(
      "The events table is missing in Supabase. Run supabase_migration_events.sql in the SQL Editor, then try again.",
    );
  }
  if (/permission denied|row-level security|violates row-level/i.test(message)) {
    return new Error(
      "Supabase refused the change (Row Level Security). Confirm your account is listed in the admin_users table.",
    );
  }
  return new Error(`Could not ${verb} the event: ${message}`);
}

let warnedAboutConfig = false;

function warnNotConfigured(): void {
  if (warnedAboutConfig) return;
  warnedAboutConfig = true;
  console.warn(
    "[events] NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY are not set — " +
      "events cannot be loaded. See SUPABASE_SETUP.md.",
  );
}

/** Anonymous client for public reads, or `null` when Supabase is not set up. */
function publicClient() {
  try {
    return createSupabasePublicClient();
  } catch {
    warnNotConfigured();
    return null;
  }
}

/** Session client for admin writes, or `null` when Supabase is not set up. */
async function adminClient() {
  try {
    return await createSupabaseServerClient();
  } catch {
    warnNotConfigured();
    return null;
  }
}

function mapEvent(row: Row): EventItem {
  return {
    id: row.id,
    title: row.title ?? "",
    description: row.description ?? "",
    image1Url: row.image_1_url ?? "",
    image1Alt: row.image_1_alt ?? "",
    image2Url: row.image_2_url ?? "",
    image2Alt: row.image_2_alt ?? "",
    linkedinUrl: row.linkedin_url ?? "",
    displayOrder: Number(row.display_order ?? 0),
    isPublished: Boolean(row.is_published),
    createdAt: row.created_at ?? "",
    updatedAt: row.updated_at ?? "",
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Public queries
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns published events ordered by display_order (for the public page).
 * The anonymous RLS policy guarantees only is_published=true rows are returned.
 */
export async function listPublishedEvents(): Promise<EventItem[]> {
  const supabase = publicClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("events")
    .select("*")
    .order("display_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) {
    log("listPublishedEvents", error);
    return [];
  }
  return ((data ?? []) as Row[]).map(mapEvent);
}

// ─────────────────────────────────────────────────────────────────────────────
// Admin queries
// ─────────────────────────────────────────────────────────────────────────────

/** Returns ALL events (published and unpublished) for the admin list. */
export async function listAllEvents(): Promise<EventItem[]> {
  const supabase = await adminClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("events")
    .select("*")
    .order("display_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) {
    log("listAllEvents", error);
    return [];
  }
  return ((data ?? []) as Row[]).map(mapEvent);
}

export async function getEventById(id: string): Promise<EventItem | null> {
  const supabase = await adminClient();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("events")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) log("getEventById", error);
  if (!data) return null;
  return mapEvent(data as Row);
}

export interface EventInput {
  title: string;
  description: string;
  image1Url: string;
  image1Alt: string;
  image2Url: string;
  image2Alt: string;
  linkedinUrl: string;
  isPublished: boolean;
}

/** Create a new event. display_order is set to max+1 automatically. */
export async function createEvent(input: EventInput): Promise<EventItem> {
  const supabase = await adminClient();
  if (!supabase) throw new Error("Supabase is not configured.");

  const { data: maxRow } = await supabase
    .from("events")
    .select("display_order")
    .order("display_order", { ascending: false })
    .limit(1);
  const nextOrder = ((maxRow as Row[] | null)?.[0]?.display_order ?? -1) + 1;

  const id = uid();
  const ts = nowIso();

  const { error } = await supabase.from("events").insert({
    id,
    title: input.title.trim(),
    description: input.description,
    image_1_url: input.image1Url.trim(),
    image_1_alt: input.image1Alt.trim(),
    image_2_url: input.image2Url.trim(),
    image_2_alt: input.image2Alt.trim(),
    linkedin_url: input.linkedinUrl.trim(),
    display_order: nextOrder,
    is_published: input.isPublished,
    created_at: ts,
    updated_at: ts,
  });

  if (error) throw eventWriteError("create", error);

  const created = await getEventById(id);
  if (!created) throw new Error("Event was created but could not be read back.");
  return created;
}

export async function updateEvent(
  id: string,
  input: EventInput,
): Promise<EventItem> {
  const supabase = await adminClient();
  if (!supabase) throw new Error("Supabase is not configured.");

  const { error } = await supabase
    .from("events")
    .update({
      title: input.title.trim(),
      description: input.description,
      image_1_url: input.image1Url.trim(),
      image_1_alt: input.image1Alt.trim(),
      image_2_url: input.image2Url.trim(),
      image_2_alt: input.image2Alt.trim(),
      linkedin_url: input.linkedinUrl.trim(),
      is_published: input.isPublished,
      updated_at: nowIso(),
    })
    .eq("id", id);

  if (error) throw eventWriteError("update", error);

  const updated = await getEventById(id);
  if (!updated) throw new Error("Event was updated but could not be read back.");
  return updated;
}

export async function deleteEvent(id: string): Promise<boolean> {
  const supabase = await adminClient();
  if (!supabase) throw new Error("Supabase is not configured.");

  const { data, error } = await supabase
    .from("events")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) throw eventWriteError("delete", error);
  return (data ?? []).length > 0;
}

/**
 * Swap an event's display_order with its neighbour in the given direction.
 * Returns the updated full list.
 */
export async function moveEvent(
  id: string,
  direction: "up" | "down",
): Promise<EventItem[]> {
  const list = await listAllEvents();
  const idx = list.findIndex((e) => e.id === id);
  if (idx === -1) return list;

  const swapWith = direction === "up" ? idx - 1 : idx + 1;
  if (swapWith < 0 || swapWith >= list.length) return list;

  const supabase = await adminClient();
  if (!supabase) return list;

  const a = list[idx];
  const b = list[swapWith];
  const now = nowIso();

  const updateOne = async (rowId: string, sortOrder: number) => {
    const { error } = await supabase
      .from("events")
      .update({ display_order: sortOrder, updated_at: now })
      .eq("id", rowId);
    if (error) log("moveEvent", error);
  };

  await updateOne(a.id, b.displayOrder);
  await updateOne(b.id, a.displayOrder);

  return listAllEvents();
}
