import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { sessionClaims } from "../lib/stalls/buyerTokens";

test("no sign-out in the app ends the account's other devices", () => {
  const files = ["app", "components", "lib"].flatMap((dir) =>
    readdirSync(dir, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.tsx?$/.test(file))
      .map((file) => join(dir, file))
  );
  const calls = files.flatMap((file) =>
    (readFileSync(file, "utf8").match(/\.signOut\([^)]*\)/g) ?? []).map((call) => `${file}: ${call}`)
  );
  assert.ok(calls.length >= 5);
  // Supabase signs out every device unless it is told "local".
  assert.deepEqual(calls.filter((call) => !call.includes("local")), []);
});

// Against the TEST database only.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const skip = !url.includes("cxxejzrxeqydygwxpalz") ? "needs the TEST database" : false;

test("signing out in one browser leaves the other signed in, and a new password does not", { skip }, async () => {
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, options);
  const email = `signout-scope-${Date.now()}@example.com`;
  const password = "Test-pass-123!";
  const { data } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  const id = data.user!.id;
  const signIn = async () => {
    const client = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, options);
    const { data } = await client.auth.signInWithPassword({ email, password });
    const token = data.session!.access_token;
    const session = sessionClaims(token).sessionId;
    const alive = async () => (await admin.rpc("stall_session_alive", { p_user: id, p_session: session })).data;
    return { client, token, alive };
  };
  try {
    const [here, phone, laptop] = [await signIn(), await signIn(), await signIn()];
    assert.equal((await admin.auth.admin.signOut(here.token, "local")).error, null);
    assert.equal(await here.alive(), false);
    assert.equal(await phone.alive(), true);
    assert.equal((await phone.client.auth.refreshSession()).error, null);

    assert.equal((await phone.client.auth.updateUser({ password: "Another-pass-456!" })).error, null);
    assert.equal(await phone.alive(), true);
    assert.equal(await laptop.alive(), false);
    assert.notEqual((await laptop.client.auth.refreshSession()).error, null);
  } finally {
    await admin.auth.admin.deleteUser(id);
  }
});
