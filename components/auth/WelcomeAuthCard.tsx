"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { Icon, ui } from "@/components/dashboard/dashboard-shell";

export function WelcomeAuthCard() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState<"email" | "google" | "github" | null>(
    null
  );
  const [errors, setErrors] = useState<{
    email?: string;
    password?: string;
    form?: string;
  }>({});
  const router = useRouter();
  const supabase = createClient();

  const handleOAuthLogin = async (provider: "google" | "github") => {
    setLoading(provider);
    setErrors({});
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${origin}/auth/callback`,
      },
    });
    if (oauthError) {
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

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (signInError) {
      setErrors({ form: signInError.message });
      setLoading(null);
      return;
    }

    router.refresh();
  };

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
          <label htmlFor="login-password" className={ui.label}>
            Password
          </label>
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
      </form>

      <div className="my-6 flex items-center gap-4">
        <div className="h-px flex-1 bg-[#E5E0DA]" />
        <span className={`text-sm ${ui.muted}`}>or continue with</span>
        <div className="h-px flex-1 bg-[#E5E0DA]" />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => handleOAuthLogin("google")}
          disabled={Boolean(loading)}
          className={ui.button}
        >
          {loading === "google" ? "Connecting…" : "Google"}
        </button>
        <button
          type="button"
          onClick={() => handleOAuthLogin("github")}
          disabled={Boolean(loading)}
          className={ui.button}
        >
          {loading === "github" ? "Connecting…" : "GitHub"}
        </button>
      </div>

      <span className="sr-only" role="status">
        {loading ? "Please wait" : ""}
      </span>
    </div>
  );
}
