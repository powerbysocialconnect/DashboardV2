import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { sessionClaims } from "../lib/stalls/buyerTokens";
import { lockIfUnproven, markUnproven } from "../lib/stalls/lockUnproven";
import { proveBuyer, provePassword } from "../lib/stalls/buyer";

// Against the TEST database only. STALL_TEST_SQL is a psql wrapper for it, for example ../testdb.sh
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const psql = process.env.STALL_TEST_SQL;
const skip = !psql || !url.includes("cxxejzrxeqydygwxpalz") ? "needs the TEST database" : false;

test("an emailed code locks out an earlier password, but not a confirmed seller, and ends what it locks", { skip }, async () => {
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, options);
  const anon = () => createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, options);
  const password = "Planted-pass-123!";

  for (const confirmed of [false, true]) {
    const email = `prehijack-${confirmed}-${Date.now()}@example.com`;
    const made = await admin.auth.admin.createUser({ email, password, email_confirm: confirmed });
    const id = made.data.user!.id;
    try {
      // Store the code the way an emailed one is stored (no email is sent).
      const column = confirmed ? "recovery_token" : "confirmation_token";
      const hash = `encode(sha224(convert_to('${email}12345678','utf8')),'hex')`;
      execFileSync("bash", [psql!, "-c",
        `update auth.users set ${column}=${hash}, ${column.replace("token", "sent_at")}=now() where id='${id}';
         insert into auth.one_time_tokens(id,user_id,token_type,token_hash,relates_to,created_at,updated_at)
         values (gen_random_uuid(),'${id}','${column}',${hash},'${email}',now(),now())`]);
      await markUnproven(admin, email);
      const proof = await anon().auth.verifyOtp({ email, token: "12345678", type: "email" });
      assert.equal(proof.error, null);
      const { sessionId, methods } = sessionClaims(proof.data.session!.access_token);
      assert.deepEqual(methods, ["otp"]);
      // Signed in before the lock runs, as an in-flight password sign-in would be.
      const early = await anon().auth.signInWithPassword({ email, password });
      const earlyClaims = sessionClaims(early.data.session!.access_token);
      assert.deepEqual(earlyClaims.methods, ["password"]);
      const alive = async (session: string) =>
        (await admin.rpc("stall_session_alive", { p_user: id, p_session: session })).data;
      const locks = async () => (await admin.from("stall_buyer_locks").select("user_id").eq("user_id", id)).data!.length;
      assert.equal(await locks(), confirmed ? 0 : 1);
      await lockIfUnproven(admin, id, sessionId);

      assert.equal(await locks(), 0);
      assert.equal(await alive(sessionId), true);
      assert.equal(await alive(earlyClaims.sessionId), confirmed);
      const old = await anon().auth.signInWithPassword({ email, password });
      assert.equal(old.error?.code, confirmed ? undefined : "invalid_credentials");

      // Changing the password ends other sessions, and with them any stall-domain cookie bound to one.
      const changed = await admin.auth.admin.updateUserById(id, { password: "Another-pass-456!" });
      assert.equal(changed.error, null);
      console.log(`session alive after admin password change: ${await alive(sessionId)}`);
      await admin.rpc("stall_end_session", { p_user: id, p_session: sessionId });
      assert.equal(await alive(sessionId), false);
    } finally {
      await admin.auth.admin.deleteUser(id);
    }
  }
});

test("a password counts only after its own user enters a code, and only until it changes", { skip }, async () => {
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, options);
  const anon = () => createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, options);
  const email = `password-proof-${Date.now()}@example.com`;
  const password = "Planted-pass-123!";
  // Confirmed: the owner clicked the link of a sign-up someone else made, so the lock does not apply.
  const { data } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  const user = data.user!;
  const proven = async () => (await admin.rpc("stall_password_proven", { p_user: user.id })).data;
  const signIn = async (secret = password) => {
    const client = anon();
    const { data, error } = await client.auth.signInWithPassword({ email, password: secret });
    assert.equal(error, null);
    return { client, id: sessionClaims(data.session!.access_token).sessionId };
  };
  try {
    const first = await signIn();
    // No code yet.
    await provePassword(admin, user.id, first.id);
    assert.equal(await proven(), false);
    // The owner enters a code in a browser that never had the password: the password stays unproven.
    await proveBuyer(admin, user);
    assert.equal(await proven(), false);
    await provePassword(admin, user.id, "00000000-0000-4000-8000-000000000000");
    assert.equal(await proven(), false);
    // The code is entered where the password was used.
    await provePassword(admin, user.id, first.id);
    assert.equal(await proven(), true);

    // A renewed token keeps its session, so a stall-domain cookie bound to it keeps working.
    const renewed = await first.client.auth.refreshSession();
    assert.equal(sessionClaims(renewed.data.session!.access_token).sessionId, first.id);
    assert.deepEqual(sessionClaims(renewed.data.session!.access_token).methods, ["password"]);

    // A new password has to be proven again, and signs the other places out.
    const other = await signIn();
    assert.equal((await other.client.auth.updateUser({ password: "Another-pass-456!" })).error, null);
    assert.equal(await proven(), false);
    const alive = async (id: string) => (await admin.rpc("stall_session_alive", { p_user: user.id, p_session: id })).data;
    assert.equal(await alive(first.id), false);
    await provePassword(admin, user.id, first.id);
    assert.equal(await proven(), false);
    await provePassword(admin, user.id, other.id);
    assert.equal(await proven(), true);

    // Nobody but the server can ask or set this.
    for (const client of [anon(), other.client]) {
      assert.notEqual((await client.rpc("stall_password_proven", { p_user: user.id })).error, null);
      assert.notEqual((await client.rpc("stall_prove_password", { p_user: user.id, p_session: other.id })).error, null);
    }
  } finally {
    await admin.auth.admin.deleteUser(user.id);
  }
});
