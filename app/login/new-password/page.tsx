"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { AuthAlert, postAuth, textLink } from "@/components/auth/EmailCodeForm";
import { Brand, Icon, ui } from "@/components/dashboard/dashboard-shell";
import { setAuthNotice } from "@/lib/auth-notice";
import { buildLoginPath } from "@/lib/auth/callbackNext";
import { createClient } from "@/lib/supabase/client";

/** The last step of "Forgot password?": reached after an emailed code, which has already signed the person in. */
export default function NewPasswordPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [shown, setShown] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{ error: string; expired?: boolean } | null>(null);

  const loginPath = () => buildLoginPath(new URLSearchParams(window.location.search).get("next"));

  useEffect(() => {
    void createClient()
      .auth.getUser()
      .then(({ data }) => {
        if (data.user?.email) setEmail(data.user.email);
        else window.location.replace(loginPath());
      });
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const problem = await postAuth("/api/auth/new-password", { password });
    if (problem) {
      setError(problem);
      setSaving(false);
      return;
    }
    setAuthNotice("welcome");
    // The sign-in page then sends a signed-in person where they were going.
    window.location.assign(loginPath());
  }

  async function startAgain() {
    await createClient().auth.signOut({ scope: "local" });
    window.location.assign(loginPath());
  }

  return (
    <main className={`${ui.root} flex min-h-screen flex-col items-center justify-center px-4 py-12`}>
      <div className="mb-8">
        <Brand
          logo={
            <div className="flex items-center gap-3">
              <Image src="/pimain2.png" alt="" width={40} height={40} className="object-contain" priority />
              <span className="text-xl font-semibold tracking-[-0.02em] text-[#141312]">
                PixeoCommerce<span className="text-[#F4B6A6]">.</span>
              </span>
            </div>
          }
        />
      </div>

      <section aria-labelledby="new-password-title" className={`${ui.panel} w-full max-w-[440px] p-6 sm:p-8`}>
        <h1 id="new-password-title" className={ui.heading}>
          Choose a new password
        </h1>
        <p className={`mb-8 mt-3 min-h-[3lh] break-words ${ui.muted}`}>
          {email && (
            <>
              This is for <span className="font-medium text-[#141312]">{email}</span>. Saving it signs you out on your other
              devices.
            </>
          )}
        </p>

        <form onSubmit={save} noValidate aria-busy={saving} className="space-y-5">
          {error && <AuthAlert>{error.error}</AuthAlert>}
          {/* Lets a password manager save the new password against the right account. */}
          <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />
          <div>
            <div className="flex items-baseline justify-between gap-4">
              <label htmlFor="new-password" className={ui.label}>
                New password
              </label>
              <button
                type="button"
                aria-pressed={shown}
                onClick={() => setShown(!shown)}
                className={textLink}
              >
                {shown ? "Hide" : "Show"}
              </button>
            </div>
            <input
              id="new-password"
              type={shown ? "text" : "password"}
              autoComplete="new-password"
              aria-describedby="new-password-hint"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={ui.input}
            />
            <p id="new-password-hint" className={`mt-2 text-sm ${ui.muted}`}>
              At least 8 characters.
            </p>
          </div>
          {error?.expired ? (
            <button type="button" onClick={() => void startAgain()} className={`${ui.primary} w-full`}>
              Ask for a new code
              <Icon name="arrow" />
            </button>
          ) : (
            <button type="submit" disabled={saving || !email || password.length < 8} className={`${ui.primary} w-full`}>
              {saving ? "Saving…" : "Save password"}
              {!saving && <Icon name="arrow" />}
            </button>
          )}
        </form>
      </section>
    </main>
  );
}
