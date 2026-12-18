import { NextRequest, NextResponse } from "next/server";
import { init } from "@/lib/bootstrap";
import { getCurrentAdmin, logActivity } from "@/lib/auth";
import { saveEventImageToStorage, UploadError } from "@/lib/uploads";
import { sanitizePlainText } from "@/lib/sanitize";

/**
 * POST /api/admin/events/upload
 *
 * Upload an image for an Event. The image is stored in the public Supabase
 * Storage bucket `story-images` under `events/` — nothing is written to the
 * local filesystem. Returns the public URL which the caller saves through
 * the events API.
 */
export async function POST(req: NextRequest) {
  init();
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form data." }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Choose an image to upload." },
      { status: 422 },
    );
  }

  const eventTitle = sanitizePlainText(formData.get("eventTitle"), 150) || "event";

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const saved = await saveEventImageToStorage(
      { buffer, declaredName: file.name, mimeType: file.type },
      eventTitle,
    );

    await logActivity(admin, "event.image.uploaded", "event", null);

    return NextResponse.json({
      ok: true,
      imageUrl: saved.publicUrl,
      fileName: saved.fileName,
    });
  } catch (err) {
    if (err instanceof UploadError) {
      return NextResponse.json({ error: err.message }, { status: 422 });
    }
    console.error("[event-upload] failed:", err);
    return NextResponse.json(
      { error: "The image could not be saved. Please try again." },
      { status: 500 },
    );
  }
}
