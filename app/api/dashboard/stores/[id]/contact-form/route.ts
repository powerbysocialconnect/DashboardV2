import { NextRequest, NextResponse } from "next/server";
import { storeApiAccess } from "@/lib/portfolio/apiAccess";
import { loadContactNeed } from "@/lib/portfolio/loadProjects";
import { validateContactNeedSettings } from "@/lib/portfolio/model";

type Props = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, props: Props) {
  const { id } = await props.params;
  const access = await storeApiAccess(id);
  if ("response" in access) return access.response;
  const need = await loadContactNeed(access.admin, id);
  return NextResponse.json({ label: need?.label ?? "", options: need?.options ?? [] });
}

export async function PUT(request: NextRequest, props: Props) {
  const { id } = await props.params;
  const access = await storeApiAccess(id);
  if ("response" in access) return access.response;
  const parsed = validateContactNeedSettings(await request.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const { error } = await access.admin.from("store_contact_settings").upsert({
    store_id: id,
    need_label: parsed.value.label,
    need_options: parsed.value.options,
    updated_at: new Date().toISOString(),
  });
  if (error) {
    console.error("[contact-form settings]", error.message);
    return NextResponse.json({ error: "Could not save the contact form choices. Please try again." }, { status: 500 });
  }
  return NextResponse.json(parsed.value);
}
