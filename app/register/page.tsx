"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { parseStallPlanParam, STALL_PLAN_LIMITS } from "@/lib/stalls/plans";
import "@/components/stalls/stall-dashboard.css";

function RegisterForm() {
  const search = useSearchParams();
  const router = useRouter();
  const stallPlan = parseStallPlanParam(search?.get("stall") ?? null);
  const planMeta = stallPlan ? STALL_PLAN_LIMITS[stallPlan] : null;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsEmailConfirm, setNeedsEmailConfirm] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const supabase = createClient();
      const nextPath = stallPlan
        ? `/dashboard/stall/setup?plan=${stallPlan}`
        : "/dashboard";
      const { data, error: signUpErr } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName.trim() || undefined,
            intended_lane: stallPlan ? "stall" : "store",
            intended_stall_plan: stallPlan ? `stall-${stallPlan}` : undefined,
          },
          emailRedirectTo:
            typeof window !== "undefined"
              ? `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`
              : undefined,
        },
      });
      if (signUpErr) {
        setError(
          signUpErr.code === "weak_password"
            ? "Please choose a longer or less common password."
            : signUpErr.code === "user_already_exists"
              ? "You already have an account with this email. Sign in instead."
              : "We could not create your account. Check your email address and try again."
        );
      } else if (data.session) {
        router.push(nextPath);
      } else {
        setNeedsEmailConfirm(true);
      }
    } catch {
      setError("Could not create your account. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="pc-sd-wrap pc-sd-signup">
      <div>
        <Link href="/" className="pc-sd-brand">
          <span>
            PixeoCommerce<b>.</b>
          </span>
        </Link>

        <section className="pc-sd-card">
          {planMeta ? (
            <div className="pc-sd-feature-head">
              <span className="pc-sd-badge">
                {planMeta.displayName} ·{" "}
                {planMeta.priceMonthly === 0 ? "Free" : `£${planMeta.priceMonthly.toFixed(2)}/mo`}
              </span>
              <span className="pc-sd-hint">Up to {planMeta.maxItems} items</span>
            </div>
          ) : null}

          <h1>{planMeta ? "Open your stall" : "Create your account"}</h1>
          <p className="pc-sd-hint">
            {planMeta
              ? "Sign up to claim your free name.pixeocommerce.com link and list your first items. 0% seller fee."
              : "Start your PixeoCommerce store, website or stall."}
          </p>

          {planMeta && planMeta.priceMonthly > 0 ? (
            <p className="pc-sd-lock-note">
              You start on Basic today and pay nothing. You can move up to {planMeta.shortLabel} from your dashboard
              once paid stall plans open.
            </p>
          ) : null}

          {needsEmailConfirm ? (
            <div className="pc-sd-price-preview" role="status">
              Check your inbox to confirm your email. Then you go straight to{" "}
              {planMeta ? "setting up your stall" : "your dashboard"}.
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              <label className="pc-sd-field">
                <span>Your name</span>
                <input
                  type="text"
                  autoComplete="name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Alex Taylor"
                />
              </label>

              <label className="pc-sd-field">
                <span>Email address</span>
                <input
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </label>

              <label className="pc-sd-field">
                <span>Password</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                />
              </label>

              {error ? (
                <p className="pc-sd-hint is-error" role="alert">
                  {error}
                </p>
              ) : null}

              <button type="submit" className="pc-sd-btn is-primary" disabled={loading}>
                {loading ? "Creating account..." : planMeta ? "Create my stall account" : "Create account"}
              </button>
            </form>
          )}

          <p className="pc-sd-hint" >
            Already have an account?{" "}
            <Link href="/login" className="pc-sd-signin">
              Sign in
            </Link>
          </p>
        </section>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={null}>
      <RegisterForm />
    </Suspense>
  );
}
