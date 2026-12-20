/** Local testing only: prints a sign-in code, because the TEST project cannot email made-up addresses. */
import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
import { validatePreviewSupabaseUrl } from "./preview-login-lib";

dotenv.config({ path: ".env.local", quiet: true });

async function main() {
  const email = process.argv[2];
  if (!email) throw new Error("Usage: node --experimental-strip-types --import ./scripts/ts-test-register.mjs scripts/buyer-code.ts you@example.com");
  const url = validatePreviewSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (error) throw error;
  console.log(data.properties.email_otp);
}

void main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
