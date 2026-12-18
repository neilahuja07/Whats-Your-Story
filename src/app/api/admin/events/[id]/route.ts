import { NextRequest, NextResponse } from "next/server";
import { init } from "@/lib/bootstrap";
import { getCurrentAdmin, logActivity } from "@/lib/auth";
import {
  getEventById,
  updateEvent,
  deleteEvent,
  moveEvent,
  listAllEvents,
  type EventInput,
} from "@/lib/repositories/events";
import { sanitizePlainText, sanitizeRichText, safeImageUrl } from "@/lib/sanitize";
import { isValidLinkedInUrl, isTrueFlag } from "@/lib/utils";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Admin Events API (single event).
 * GET    — fetch one event
 * PATCH  — update (full form save) or action: "moveUp" | "moveDown" | "publish" | "unpublish"
 * DELETE — delete (with confirmation in the UI)
 */

const STORAGE_BUCKET = "story-images";

async function guard() {
  return getCurrentAdmin();
}

/** Best-effort removal of an event image from Storage. */
async function removeFromStorage(imageUrl: string): Promise<void> {
  if (!imageUrl) return;
  const marker = `/story-images/`;
  const idx = imageUrl.indexOf(marker);
  if (idx === -1) return;
  const objectPath = decodeURIComponent(imageUrl.slice(idx + marker.length));
  if (!objectPath.startsWith("events/")) return;
  try {
    const supabase = await createSupabaseServerClient();
    await supabase.storage.from(STORAGE_BUCKET).remove([objectPath]);
  } catch (err) {
    console.warn("[events] could not remove storage object:", err);
  }
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  init();
  const admin = await guard();
  if (!admin) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const { id } = await params;
  const event = await getEventById(id);
  if (!event) return NextResponse.json({ error: "Event not found." }, { status: 404 });
  return NextResponse.json({ event });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  init();
  const admin = await guard();
  if (!admin) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const { id } = await params;
  const existing = await getEventById(id);
  if (!existing)
    return NextResponse.json({ error: "Event not found." }, { status: 404 });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  /* -------- simple actions -------- */
  const action = typeof body.action === "string" ? body.action : null;
  if (action) {
    try {
      switch (action) {
        case "moveUp":
        case "moveDown": {
          const events = await moveEvent(id, action === "moveUp" ? "up" : "down");
          await logActivity(admin, "event.reordered", "event", id);
          return NextResponse.json({ ok: true, events });
        }
        case "publish": {
          const event = await updateEvent(id, {
            title: existing.title,
            description: existing.description,
            image1Url: existing.image1Url,
            image1Alt: existing.image1Alt,
            image2Url: existing.image2Url,
            image2Alt: existing.image2Alt,
            linkedinUrl: existing.linkedinUrl,
            isPublished: true,
          });
          await logActivity(admin, "event.published", "event", id);
          return NextResponse.json({ ok: true, event });
        }
        case "unpublish": {
          const event = await updateEvent(id, {
            title: existing.title,
            description: existing.description,
            image1Url: existing.image1Url,
            image1Alt: existing.image1Alt,
            image2Url: existing.image2Url,
            image2Alt: existing.image2Alt,
            linkedinUrl: existing.linkedinUrl,
            isPublished: false,
          });
          await logActivity(admin, "event.unpublished", "event", id);
          return NextResponse.json({ ok: true, event });
        }
        default:
          return NextResponse.json({ error: "Unknown action." }, { status: 400 });
      }
    } catch (err) {
      console.error(`[admin/events] action "${action}" failed:`, err);
      return NextResponse.json(
        {
          error:
            err instanceof Error && err.message
              ? err.message
              : "The change could not be saved. Please try again.",
        },
        { status: 500 },
      );
    }
  }

  /* -------- full form save -------- */
  const title = sanitizePlainText(body.title, 200);
  if (!title) {
    return NextResponse.json({ error: "Event title is required." }, { status: 422 });
  }

  const rawLinkedin = sanitizePlainText(body.linkedinUrl, 500);
  if (rawLinkedin && !isValidLinkedInUrl(rawLinkedin)) {
    return NextResponse.json(
      { error: "LinkedIn URL must be a valid https://linkedin.com/… address." },
      { status: 422 },
    );
  }

  // Respect explicit removal (empty string) as well as replacement.
  const nextImage1Url =
    typeof body.image1Url === "string"
      ? safeImageUrl(body.image1Url)
      : existing.image1Url;
  const nextImage2Url =
    typeof body.image2Url === "string"
      ? safeImageUrl(body.image2Url)
      : existing.image2Url;

  if (existing.image1Url && nextImage1Url !== existing.image1Url) {
    await removeFromStorage(existing.image1Url);
  }
  if (existing.image2Url && nextImage2Url !== existing.image2Url) {
    await removeFromStorage(existing.image2Url);
  }

  const input: EventInput = {
    title,
    description: sanitizeRichText(
      typeof body.description === "string" ? body.description : "",
    ),
    image1Url: nextImage1Url,
    image1Alt: sanitizePlainText(body.image1Alt, 300),
    image2Url: nextImage2Url,
    image2Alt: sanitizePlainText(body.image2Alt, 300),
    linkedinUrl: rawLinkedin,
    isPublished: isTrueFlag(body.isPublished),
  };

  try {
    const event = await updateEvent(id, input);
    await logActivity(admin, "event.updated", "event", id);
    return NextResponse.json({ ok: true, event });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  init();
  const admin = await guard();
  if (!admin) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const { id } = await params;
  const existing = await getEventById(id);
  if (!existing)
    return NextResponse.json({ error: "Event not found." }, { status: 404 });

  let deleted: boolean;
  try {
    deleted = await deleteEvent(id);
  } catch (err) {
    console.error("[admin/events] delete failed:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error && err.message
            ? err.message
            : "The event could not be deleted. Please try again.",
      },
      { status: 500 },
    );
  }
  if (!deleted)
    return NextResponse.json({ error: "Event not found." }, { status: 404 });

  await Promise.all([
    removeFromStorage(existing.image1Url),
    removeFromStorage(existing.image2Url),
  ]);

  await logActivity(admin, "event.deleted", "event", id);

  const events = await listAllEvents();
  return NextResponse.json({ ok: true, events });
}
