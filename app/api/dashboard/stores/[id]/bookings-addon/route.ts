import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { stripe } from "@/lib/stripe";
import {
  BookingsAddonError,
  cancelBookingsAddon,
  keepBookingsAddon,
  loadAddonStore,
  readBookingsAddonState,
  startBookingsAddonCheckout,
  type AddonStoreRow,
} from "@/lib/billing/bookingsAddon";

type Props = { params: Promise<{ id: string }> };
type Context = {
  admin: ReturnType<typeof createAdminClient>;
  user: { id: string; email?: string | null };
  store: AddonStoreRow;
  isOwner: boolean;
};

async function handle(props: Props, ownerOnly: boolean, work: (context: Context) => Promise<unknown>) {
  try {
    const { id } = await props.params;
    const { data, error } = await (await createServerSupabaseClient()).auth.getUser();
    if (error || !data.user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
    const user = data.user;

    const admin = createAdminClient();
    const store = await loadAddonStore(admin, id);
    const isOwner = Boolean(store && store.owner_id === user.id);
    if (!isOwner) {
      const { data: profile } = await admin.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
      // Somebody else's website and a website that does not exist look the same.
      if (!profile?.is_admin || !store) return NextResponse.json({ error: "Website not found." }, { status: 404 });
      if (ownerOnly) {
        return NextResponse.json({ error: "Only the website owner can buy or cancel this add-on." }, { status: 403 });
      }
    }
    return NextResponse.json(await work({ admin, user, store: store!, isOwner }));
  } catch (error) {
    if (error instanceof BookingsAddonError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    }
    console.error("[bookings-addon]", error);
    return NextResponse.json(
      { error: "We could not reach the billing service. Please try again in a moment." },
      { status: 502 }
    );
  }
}

const freshState = async ({ admin, store }: Context) =>
  readBookingsAddonState(stripe, (await loadAddonStore(admin, store.id)) ?? store, true);

/** What Billing shows about the add-on. */
export async function GET(_request: NextRequest, props: Props) {
  return handle(props, false, ({ store, isOwner }) => readBookingsAddonState(stripe, store, isOwner));
}

/** Buy: { interval: "monthly" | "yearly" } answers the Stripe checkout address. */
export async function POST(request: NextRequest, props: Props) {
  return handle(props, true, async ({ admin, user, store }) => {
    const body = await request.json().catch(() => null);
    const interval = body?.interval;
    if (interval !== "monthly" && interval !== "yearly") {
      throw new BookingsAddonError("Choose monthly or yearly.", 400, "invalid_interval");
    }
    return startBookingsAddonCheckout(admin, stripe, { storeId: store.id, user, interval, origin: request.nextUrl.origin });
  });
}

/** Take back a cancellation while the paid time still runs. */
export async function PUT(_request: NextRequest, props: Props) {
  return handle(props, true, async (context) => {
    await keepBookingsAddon(context.admin, stripe, context.store.id);
    return freshState(context);
  });
}

/** Cancel: it stays on until the end of the time that is paid for. */
export async function DELETE(_request: NextRequest, props: Props) {
  return handle(props, true, async (context) => {
    await cancelBookingsAddon(context.admin, stripe, context.store.id);
    return freshState(context);
  });
}
