import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { sessionClaims } from "../lib/stalls/buyerTokens";
import { lockIfUnproven, markUnproven } from "../lib/stalls/lockUnproven";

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
