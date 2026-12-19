import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";

const ALLOWED_IMAGE_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB max per photo
const MAX_UPLOADS_PER_IP_PER_HOUR = 15;

const uploadHits = new Map<string, number[]>();

function getClientIp(request: NextRequest): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

function checkUploadRateLimit(ip: string): boolean {
  if (ip === "unknown") return true;
  const now = Date.now();
  const cutoff = now - 60 * 60 * 1000;
  const prev = (uploadHits.get(ip) ?? []).filter((ts) => ts > cutoff);
  if (prev.length >= MAX_UPLOADS_PER_IP_PER_HOUR) {
    uploadHits.set(ip, prev);
    return false;
  }
  prev.push(now);
  uploadHits.set(ip, prev);
  if (uploadHits.size > 500) {
    for (const [k, v] of uploadHits.entries()) {
      if (v.every((ts) => ts <= cutoff)) uploadHits.delete(k);
    }
  }
  return true;
}

function matchesImageMagicBytes(buf: Buffer, mime: string): boolean {
  if (mime === "image/png") {
    return buf.length >= 4 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (mime === "image/jpeg") {
    return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === "image/webp") {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
}

/**
 * POST /api/storefront/stalls/report/upload
 * Uploads a single compressed buyer report photo to Supabase storage (`store-images` bucket).
 * Only accepts valid JPEG/PNG/WebP images up to 5 MB for active stalls, rate-limited per IP.
 */
export async function POST(request: NextRequest) {
  try {
    const ip = getClientIp(request);
    if (!checkUploadRateLimit(ip)) {
      return NextResponse.json(
        { error: "Too many photo uploads. Please try again later." },
        { status: 429 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");
    const storeIdRaw = formData.get("storeId");
    const storeId = typeof storeIdRaw === "string" ? storeIdRaw.trim() : "";

    if (!storeId) {
      return NextResponse.json({ error: "Missing stall ID." }, { status: 400 });
    }
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No image file provided." }, { status: 400 });
    }
    if (!ALLOWED_IMAGE_MIME.has(file.type)) {
      return NextResponse.json(
        { error: "Only JPEG, PNG, or WebP photos are allowed." },
        { status: 400 }
      );
    }
    if (file.size === 0 || file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: "Photo must be under 5 MB." },
        { status: 400 }
      );
    }

    const admin = createAdminClient();

    const { data: store } = await admin
      .from("stores")
      .select("id, lane")
      .eq("id", storeId)
      .maybeSingle();

    if (!store || store.lane !== "stall") {
      return NextResponse.json({ error: "Stall not found." }, { status: 404 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (!matchesImageMagicBytes(buffer, file.type)) {
      return NextResponse.json(
        { error: "File contents do not match an image." },
        { status: 400 }
      );
    }

    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const filePath = `stall-reports/${storeId}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;

    const { error: uploadErr } = await admin.storage
      .from("store-images")
      .upload(filePath, buffer, { contentType: file.type, upsert: false });

    if (uploadErr) {
      console.error("[storefront/stalls/report/upload POST]", uploadErr);
      return NextResponse.json({ error: "Could not upload photo." }, { status: 500 });
    }

    const {
      data: { publicUrl },
    } = admin.storage.from("store-images").getPublicUrl(filePath);

    return NextResponse.json({ url: publicUrl }, { status: 201 });
  } catch (err) {
    console.error("[storefront/stalls/report/upload POST]", err);
    return NextResponse.json({ error: "Could not upload photo." }, { status: 500 });
  }
}
