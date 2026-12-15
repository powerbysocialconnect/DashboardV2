"use client";

import { useSiteWords } from "@/components/dashboard/SiteModeContext";
import Link from "next/link";
import { useState } from "react";
import { Check, ChevronDown, ArrowRight } from "lucide-react";
import { ui } from "@/components/dashboard/dashboard-shell";
import type { SetupStep } from "@/lib/dashboard/setupSteps";

export function SetupGuide({ steps }: { steps: SetupStep[] }) {
  const w = useSiteWords();
  const doneCount = steps.filter((s) => s.done).length;
  const allDone = doneCount === steps.length;
  const [open, setOpen] = useState(!allDone);
  const next = steps.find((s) => !s.done);

  return (
    <section className={`${ui.panel} mb-6 p-5 sm:p-6`} aria-labelledby="setup-guide-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 id="setup-guide-title" className={ui.subheading}>
            {allDone ? `Your ${w.site} is set up` : `Set up your ${w.site}`}
          </h2>
          <p className={`mt-1 text-sm ${ui.muted}`}>
            {allDone ? "All five steps are done." : `${doneCount} of ${steps.length} done. ${next ? `Next: ${next.title.toLowerCase()}.` : ""}`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="setup-guide-steps"
          className={`inline-flex min-h-11 items-center gap-2 rounded px-2 text-sm font-medium ${ui.focus}`}
        >
          {open ? "Hide steps" : "Show steps"}
          <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
      </div>

      <div
        className="mt-4 h-2 overflow-hidden rounded-full bg-[#EFEBE6]"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={steps.length}
        aria-valuenow={doneCount}
        aria-label="Setup progress"
      >
        <div className="h-full rounded-full bg-[#141312] transition-all" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
      </div>

      {open && (
        <ol id="setup-guide-steps" className="mt-4 divide-y divide-[#E5E0DA]">
          {steps.map((step, i) => (
            <li key={step.key} className="grid grid-cols-[auto_1fr] items-start gap-x-3 gap-y-3 py-4 sm:grid-cols-[auto_1fr_auto] sm:items-center sm:py-3">
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${
                  step.done ? "border-[#28563B] bg-[#28563B] text-white" : "border-[#CFC8C0] text-[#514A45]"
                }`}
                aria-hidden="true"
              >
                {step.done ? <Check className="h-4 w-4" /> : i + 1}
              </span>
              <div className="min-w-0">
                <p className={`font-medium ${step.done ? "text-[#6B625D] line-through decoration-[#CFC8C0]" : ""}`}>
                  {step.title}
                  <span className="sr-only">{step.done ? " (done)" : " (not done yet)"}</span>
                </p>
                <p className={`text-sm ${ui.muted}`}>{step.hint}</p>
                {step.secondary && (
                  <Link
                    href={step.secondary.href}
                    className={`mt-1 inline-flex min-h-11 items-start gap-1.5 py-2.5 text-sm underline-offset-4 hover:underline sm:min-h-0 sm:py-1 ${ui.muted} ${ui.focus}`}
                  >
                    {step.secondary.label}
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </Link>
                )}
              </div>
              <Link href={step.href} className={`${ui.button} col-start-2 w-full justify-center gap-2 sm:col-start-3 sm:w-auto sm:shrink-0`}>
                {step.cta}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
