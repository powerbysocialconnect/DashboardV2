import { NextRequest, NextResponse } from "next/server";
import { domainErrorResponse, requireMerchantStore } from "@/lib/domains/auth";
import { connectDomain, DomainServiceError } from "@/lib/domains/service";
import { createAdminClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { user, store } = await requireMerchantStore(body?.storeId);

    const domainInput = typeof body?.domain === "string" ? body.domain.trim() : "";
    const provider = typeof body?.provider === "string" ? body.provider.trim() : "";
    const contactPreference =
      typeof body?.contactPreference === "string" ? body.contactPreference.trim() : "guided_call";
    const ownershipConfirmed = Boolean(body?.ownershipConfirmed);

    if (!domainInput) {
      throw new DomainServiceError("Please enter the domain you want Pixeo to set up.", 400);
    }
    if (!ownershipConfirmed) {
      throw new DomainServiceError(
        "Please confirm you own this domain and authorize Pixeo to add DNS records.",
        400
      );
    }

    const domains = await connectDomain(store.id, domainInput, user.id, "concierge");
    const admin = createAdminClient();

    const { error: noteError } = await admin.from("project_notes").insert({
      store_id: store.id,
      sender_role: "customer",
      sender_name: user.email || store.name || "Store Owner",
      body: `[domain] Done-for-you custom domain setup requested for ${domains[0]?.domain || domainInput}\nProvider: ${provider || "Not specified"}\nPreference: ${contactPreference === "delegate" ? "Delegate / collaborator access" : "Guided call / screen-share"}\nOwnership confirmed: Yes`,
      is_read: false,
      is_urgent: false,
    });

    if (noteError) {
      throw new DomainServiceError(
        `Domain saved, but failed to create concierge message: ${noteError.message}`,
        500,
        "NOTE_INSERT_FAILED"
      );
    }

    return NextResponse.json({ domains, ok: true }, { status: 201 });
  } catch (err) {
    return domainErrorResponse(err);
  }
}
