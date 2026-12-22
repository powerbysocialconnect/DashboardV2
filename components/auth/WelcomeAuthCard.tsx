"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { reloadAfterSignIn } from "@/lib/auth/afterEmailSignIn";
import { buildOAuthCallbackUrl } from "@/lib/auth/callbackNext";
import Image from "next/image";
import { Icon, ui } from "@/components/dashboard/dashboard-shell";
import { setAuthNotice, takeAuthNotice } from "@/lib/auth-notice";
import { EmailCodeForm, sendEmailCode, textLink, type CodePurpose } from "@/components/auth/EmailCodeForm";

const looksLikeEmail = (value: string) => /^\S+@\S+\.\S+$/.test(value.trim());

const oauthProviders = {
  google: {
    label: "Google",
    icon: "/icons/google.png",
  },
  github: {
    label: "GitHub",
    icon: "/icons/github.png",
  },
} as const;

export function WelcomeAuthCard({ nextPath }: { nextPath?: string | null } = {}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState<
    "email" | "code" | "google" | "github" | null
  >(null);
  const [codeStep, setCodeStep] = useState<{ purpose: CodePurpose; sent: boolean } | null>(null);
  const [errors, setErrors] = useState<{
    email?: string;
    password?: string;
    form?: string;
  }>({});
  const supabase = createClient();

  const handleOAuthLogin = async (provider: "google" | "github") => {
    setLoading(provider);
    setErrors({});
    setAuthNotice("welcome");
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: buildOAuthCallbackUrl(origin, nextPath),
      },
    });
    if (oauthError) {
      takeAuthNotice();
      setErrors({ form: oauthError.message });
      setLoading(null);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: { email?: string; password?: string } = {};
    if (!email.trim()) nextErrors.email = "Please enter your email.";
    if (!password) nextErrors.password = "Please enter your password.";
    if (nextErrors.email || nextErrors.password) {
      setErrors(nextErrors);
      return;
    }

    setLoading("email");
    setErrors({});
    setAuthNotice("welcome");

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (signInError) {
      takeAuthNotice();
      setErrors({ form: signInError.message });
      setLoading(null);
      return;
    }

    reloadAfterSignIn();
  };

  const handleEmailCode = async () => {
    if (!looksLikeEmail(email)) {
      setErrors({ email: "Enter your email, then we can send the code." });
      document.getElementById("login-email")?.focus();
      return;
    }
    setLoading("code");
    setErrors({});
    const problem = await sendEmailCode(email);
    setLoading(null);
    if (problem) setErrors({ form: problem });
    else setCodeStep({ purpose: "sign-in", sent: true });
  };

  if (codeStep) {
    return (
      <EmailCodeForm
        purpose={codeStep.purpose}
        sent={codeStep.sent}
        email={email}
        onEmailChange={setEmail}
        nextPath={nextPath}
        onBack={() => setCodeStep(null)}
      />
    );
  }

  return (
    <div aria-busy={Boolean(loading)}>
      <form onSubmit={handleLogin} noValidate className="space-y-5">
        {errors.form && (
          <p
            role="alert"
            className="rounded-lg border border-[#D7A6A6] bg-[#FFF5F5] p-3 text-sm text-[#A32929]"
          >
            {errors.form}
          </p>
        )}

        <div>
          <label htmlFor="login-email" className={ui.label}>
            Email
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder="name@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? "login-email-error" : undefined}
            className={ui.input}
          />
          {errors.email && (
            <p role="alert" id="login-email-error" className={ui.error}>
              {errors.email}
            </p>
          )}
        </div>

        <div>
          <div className="flex items-baseline justify-between gap-4">
            <label htmlFor="login-password" className={ui.label}>
              Password
            </label>
            <button
              type="button"
              onClick={() => {
                setErrors({});
                setCodeStep({ purpose: "new-password", sent: false });
              }}
              disabled={Boolean(loading)}
              className={textLink}
            >
              Forgot password?
            </button>
          </div>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={Boolean(errors.password)}
            aria-describedby={
              errors.password ? "login-password-error" : undefined
            }
            className={ui.input}
          />
          {errors.password && (
            <p role="alert" id="login-password-error" className={ui.error}>
              {errors.password}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={Boolean(loading)}
          className={`${ui.primary} w-full`}
        >
          {loading === "email" ? "Signing in…" : "Sign in"}
          {loading !== "email" && <Icon name="arrow" />}
        </button>
        <button
          type="button"
          onClick={handleEmailCode}
          disabled={Boolean(loading)}
          className={`${ui.button} !mt-3 w-full`}
        >
          {loading === "code" ? "Sending…" : "Email me a code"}
        </button>
      </form>

      <div className="my-6 flex items-center gap-4">
        <div className="h-px flex-1 bg-[#E5E0DA]" />
        <span className={`text-sm ${ui.muted}`}>or continue with</span>
        <div className="h-px flex-1 bg-[#E5E0DA]" />
      </div>

      <div className="grid grid-cols-2 gap-3">
        {(Object.keys(oauthProviders) as Array<keyof typeof oauthProviders>).map(
          (provider) => (
            <button
              key={provider}
              type="button"
              onClick={() => handleOAuthLogin(provider)}
              disabled={Boolean(loading)}
              aria-busy={loading === provider}
              className={ui.button}
            >
              <Image
                src={oauthProviders[provider].icon}
                alt=""
                aria-hidden
                width={18}
                height={18}
                className="h-[18px] w-[18px] shrink-0 object-contain"
              />
              {loading === provider
                ? "Connecting…"
                : oauthProviders[provider].label}
            </button>
          )
        )}
      </div>

      <span className="sr-only" role="status">
        {loading ? "Please wait" : ""}
      </span>
    </div>
  );
}
