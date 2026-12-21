"use client";

import { useEffect, useState } from "react";

export default function StorefrontPasswordField({ invalid, label = "Store password" }: { invalid: boolean; label?: string }) {
  const [enhanced, setEnhanced] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => setEnhanced(true), []);

  return (
    <div>
      <label htmlFor="storefront-password" className="mb-2 block text-sm font-medium">
        {label}
      </label>
      <div className="relative">
        <input
          id="storefront-password"
          name="password"
          type={visible ? "text" : "password"}
          autoComplete="current-password"
          data-gate-field
          autoCapitalize="none"
          spellCheck={false}
          autoFocus
          required
          aria-invalid={invalid}
          aria-describedby={invalid ? "storefront-password-error" : undefined}
          className="h-12 w-full rounded-lg border border-[var(--gate-input-border)] bg-[var(--gate-paper)] pl-3 pr-20 text-base focus:outline-none focus-visible:outline-none focus:border-[var(--gate-ink)] focus:shadow-[inset_0_0_0_1px_var(--gate-ink)] aria-[invalid=true]:border-[var(--gate-error)]"
        />
        {enhanced && (
          <button
            type="button"
            aria-controls="storefront-password"
            onClick={() => setVisible(!visible)}
            className="absolute inset-y-0 right-0 min-w-16 rounded-r-lg px-3 text-sm font-medium underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[var(--gate-ink)]"
          >
            {visible ? "Hide" : "Show"}
          </button>
        )}
      </div>
    </div>
  );
}
