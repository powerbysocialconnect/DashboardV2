import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { EVIDENCE_BUCKET, issueRpc } from "@/lib/issues/data";
import { buyerIssue, issueFailure, refuseCode } from "@/lib/issues/http";
import { cleanImage } from "@/lib/issues/imageClean";
import { sameOrigin } from "@/lib/stalls/buyerTokens";
import { ipLimited, overLimit, refuse, reply } from "@/lib/stalls/chatHttp";

const MAX_BYTES = 4 * 1024 * 1024;
const TOO_BIG = "Photos can be up to 4 MB.";

/**
 * One photo as the raw request body. The type comes from the file's own bytes, never its name or header, and
 * only the rebuilt picture is stored: no location, camera details or anything hidden behind it.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ requestId: string }> }) {
  try {
    if (!sameOrigin(request)) return refuse("Please try again from your order page.", 403);
    const length = Number(request.headers.get("content-length") ?? NaN);
    if (!Number.isInteger(length) || length < 1) return refuse("Choose a photo first.", 411);
    if (length > MAX_BYTES) return refuse(TOO_BIG, 413);

    const admin = createAdminClient();
    if (await ipLimited(admin, request, "issue-photo", 30)) return refuse("Too many photos at once. Wait a minute.", 429);
    const found = await buyerIssue(admin, request, (await params).requestId);
    if ("error" in found) return found.error;
    const { who, issue } = found;
    if (await overLimit(admin, `issue-photo:${who.userId ?? issue.order_id}`, 30, 3600)) {
      return refuse("Too many photos. Please wait a while and try again.", 429);
    }

    const raw = Buffer.from(await request.arrayBuffer());
    if (raw.length > MAX_BYTES) return refuse(TOO_BIG, 413);
    const image = cleanImage(raw);
    if (!image) return refuse("That file is not a photo we can use. Please use JPG, PNG or WebP.", 415);

    const slot = await issueRpc(admin, "order_issue_add_photo", {
      p_request: issue.id,
      p_buyer: who.userId,
      p_by_link: who.link,
      p_mime: image.mime,
      p_bytes: image.data.length,
      p_sha256: createHash("sha256").update(image.data).digest("hex"),
    });
    if (!slot.ok) return refuseCode(slot.code);
    if (slot.duplicate) return reply({ ok: true, id: slot.id });

    const stored = await admin.storage
      .from(EVIDENCE_BUCKET)
      .upload(String(slot.path), image.data, { contentType: image.mime, upsert: false });
    // The unfinished record stays, so the daily job removes whatever did arrive.
    if (stored.error) throw stored.error;
    const { error } = await admin
      .from("order_issue_photos")
      .update({ uploaded_at: new Date().toISOString() })
      .eq("id", slot.id);
    if (error) throw error;
    return reply({ ok: true, id: slot.id }, 201);
  } catch (err) {
    return issueFailure(err);
  }
}
