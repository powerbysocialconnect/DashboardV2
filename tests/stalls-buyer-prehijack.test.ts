import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { confirmedByThisSignIn, lockEarlierSignIns } from "../lib/stalls/lockUnproven";

test("only the sign-in that confirms an address counts as its first proof", () => {
  const at = "2026-01-01T10:00:00.000Z";
  assert.equal(confirmedByThisSignIn({ email_confirmed_at: at, last_sign_in_at: "2026-01-01T10:00:00.010Z" }), true);
  assert.equal(confirmedByThisSignIn({ email_confirmed_at: at, last_sign_in_at: "2026-01-03T09:00:00Z" }), false);
  assert.equal(confirmedByThisSignIn({ email_confirmed_at: undefined, last_sign_in_at: at }), false);
});

// Against the TEST database only. STALL_TEST_SQL is a psql wrapper for it, for example ../testdb.sh
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const psql = process.env.STALL_TEST_SQL;
const skip = !psql || !url.includes("cxxejzrxeqydygwxpalz") ? "needs the TEST database" : false;

test("an emailed code locks out an earlier password, but not a confirmed seller", { skip }, async () => {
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
      // A real seller confirmed theirs long ago, not seconds before this test.
      if (confirmed) execFileSync("bash", [psql!, "-c", `update auth.users set email_confirmed_at=now() - interval '1 day' where id='${id}'`]);
      const proof = await anon().auth.verifyOtp({ email, token: "12345678", type: "email" });
      assert.equal(proof.error, null);
      await lockEarlierSignIns(admin, proof.data.user!, proof.data.session!.access_token);

      const old = await anon().auth.signInWithPassword({ email, password });
      assert.equal(old.error?.code, confirmed ? undefined : "invalid_credentials");
    } finally {
      await admin.auth.admin.deleteUser(id);
    }
  }
});
