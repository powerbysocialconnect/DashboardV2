"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { Icon, ui } from "@/components/dashboard/dashboard-shell";

export function WelcomeAuthCard() {
  const [step, setStep] = useState<"email" | "password">("email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState<"email" | "google" | "github" | null>(
    null
  );
  const [error, setError] = useState("");
  const router = useRouter();
  const supabase = createClient();

  const handleOAuthLogin = async (provider: "google" | "github") => {
    setLoading(provider);
    setError("");
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${origin}/auth/callback`,
      },
    });
    if (oauthError) {
      setError(oauthError.message);
      setLoading(null);
    }
  };

  const handleContinue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      setError("Please enter your email");
      return;
    }
    setError("");
    setStep("password");
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading("email");
    setError("");

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (signInError) {
      setError(signInError.message);
      setLoading(null);
      return;
    }

    router.refresh();
  };

  return (
    <div>
      {step === "email" ? (
        <form onSubmit={handleContinue} className="space-y-5">
          {error && (
            <p
              role="alert"
              className="rounded-lg border border-[#D7A6A6] bg-[#FFF5F5] p-3 text-sm text-[#A32929]"
            >
              {error}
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
              aria-invalid={Boolean(error)}
              className={ui.input}
              required
            />
          </div>
          <button
            type="submit"
            disabled={Boolean(loading)}
            className={`${ui.primary} w-full`}
          >
            Continue with Email
            <Icon name="arrow" />
          </button>
        </form>
      ) : (
        <form onSubmit={handleLogin} className="space-y-5">
          {error && (
            <p
              role="alert"
              className="rounded-lg border border-[#D7A6A6] bg-[#FFF5F5] p-3 text-sm text-[#A32929]"
            >
              {error}
            </p>
          )}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <label htmlFor="login-password" className="font-medium tracking-[0.02em]">
                Password
              </label>
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setStep("email");
                }}
                className={`inline-flex items-center gap-1 rounded px-1 text-sm ${ui.muted} hover:text-[#141312] ${ui.focus}`}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Change Email
              </button>
            </div>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(error)}
              className={ui.input}
              autoFocus
              required
            />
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
      )}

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
