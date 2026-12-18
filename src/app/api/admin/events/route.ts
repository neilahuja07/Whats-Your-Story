import { NextRequest, NextResponse } from "next/server";
import { init } from "@/lib/bootstrap";
import { getCurrentAdmin, logActivity } from "@/lib/auth";
import { listAllEvents, createEvent } from "@/lib/repositories/events";
import { sanitizePlainText, sanitizeRichText, safeImageUrl } from "@/lib/sanitize";
import { isValidLinkedInUrl, isTrueFlag } from "@/lib/utils";

/**
 * GET /api/admin/events
 * Returns all events (published and unpublished) for the admin list.
 */
export async function GET() {
  init();
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const events = await listAllEvents();
  return NextResponse.json({ events });
}

/**
 * POST /api/admin/events
 * Create a new event.
 */
export async function POST(req: NextRequest) {
  init();
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const title = sanitizePlainText(body.title, 200);
  if (!title) {
    return NextResponse.json(
      { error: "Event title is required." },
      { status: 422 },
    );
  }

  const rawLinkedin = sanitizePlainText(body.linkedinUrl, 500);
  if (rawLinkedin && !isValidLinkedInUrl(rawLinkedin)) {
    return NextResponse.json(
      { error: "LinkedIn URL must be a valid https://linkedin.com/… address." },
      { status: 422 },
    );
  }

  try {
    const event = await createEvent({
      title,
      description: sanitizeRichText(
        typeof body.description === "string" ? body.description : "",
      ),
      image1Url: safeImageUrl(body.image1Url),
      image1Alt: sanitizePlainText(body.image1Alt, 300),
      image2Url: safeImageUrl(body.image2Url),
      image2Alt: sanitizePlainText(body.image2Alt, 300),
      linkedinUrl: rawLinkedin,
      isPublished: isTrueFlag(body.isPublished),
    });

    await logActivity(admin, "event.created", "event", event.id);
    return NextResponse.json({ ok: true, event }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
