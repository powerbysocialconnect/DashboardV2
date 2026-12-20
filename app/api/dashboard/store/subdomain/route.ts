import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient, createAdminClient } from "@/lib/supabase/server";
import {
  sanitizeSubdomain,
  validateSubdomain,
  isSubdomainTaken,
} from "@/lib/stores/subdomain";
import { isStoreOnScreen, STORE_CHANGED_ERROR } from "@/lib/admin/editStore";
import { noteAdminEdit, resolveDashboardStoreId } from "@/lib/admin/editStoreServer";
import { isStallStore } from "@/lib/stalls/plans";

/**
 * Merchant endpoint for updating their own store's subdomain.
 */
export async function PUT(request: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { subdomain: rawSubdomain, storeId: storeIdFromScreen } = await request.json();
    const subdomain = sanitizeSubdomain(rawSubdomain || "");

    const validationError = validateSubdomain(subdomain);
    if (validationError) {
      return NextResponse.json({ error: validationError }, { status: 400 });
    }

    // Resolve the merchant's store (or the client store an admin is editing)
    const adminClient = createAdminClient();
    const { storeId, adminEdit } = await resolveDashboardStoreId(user.id, adminClient);
    const store = storeId ? { id: storeId } : null;

    if (!store) {
      return NextResponse.json({ error: "Store not found" }, { status: 404 });
    }
    if (!isStoreOnScreen(storeIdFromScreen, store.id)) {
      return NextResponse.json({ error: STORE_CHANGED_ERROR }, { status: 409 });
    }
    if (adminEdit && isStallStore(adminEdit) && adminEdit.owner_id !== user.id) {
      return NextResponse.json(
        { error: "Only the stall owner can change the stall link.", code: "OWNER_ONLY" },
        { status: 403 }
      );
    }

    const taken = await isSubdomainTaken(adminClient, subdomain, store.id);
    if (taken) {
      return NextResponse.json(
        { error: `Subdomain "${subdomain}" is already taken` },
        { status: 409 }
      );
    }

    const { error: updateError } = await adminClient
      .from("stores")
      .update({ subdomain })
      .eq("id", store.id);

    if (updateError) {
      return NextResponse.json(
        { error: "Failed to update subdomain" },
        { status: 500 }
      );
    }

    if (adminEdit) {
      await noteAdminEdit({
        profile: { id: user.id, is_admin: true },
        store: adminEdit,
        area: "Store address",
        detail: `Changed to ${subdomain}`,
        admin: adminClient,
      });
    }

    return NextResponse.json({ subdomain });
  } catch {
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
