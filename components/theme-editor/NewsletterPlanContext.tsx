"use client";

import { createContext, useContext, type ComponentProps } from "react";
import Link from "next/link";
import { Lock } from "lucide-react";
import { SectionFieldGroup } from "./ThemeFieldEditor";

/**
 * Tells the editor whether the newsletter section is locked on the store's plan.
 * Defaults to unlocked, so admin and other editors are unaffected unless a provider sets it.
 */
const NewsletterPlanContext = createContext<{ locked: boolean }>({ locked: false });

export function NewsletterPlanProvider({
  locked,
  children,
}: {
  locked: boolean;
  children?: React.ReactNode;
}) {
  return <NewsletterPlanContext.Provider value={{ locked }}>{children}</NewsletterPlanContext.Provider>;
}

export function useNewsletterLocked(): boolean {
  return useContext(NewsletterPlanContext).locked;
}

export function NewsletterLockedNotice() {
  return (
    <div className="flex items-start gap-3 rounded-md border border-border bg-muted/40 p-4 text-sm">
      <Lock aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
      <p>
        Included with Pro and Custom.{" "}
        <Link href="/dashboard/billing" className="font-medium underline underline-offset-2">
          View plans
        </Link>
      </p>
    </div>
  );
}

/**
 * Drop-in replacement for SectionFieldGroup. For the newsletter section on a locked plan it
 * shows the lock notice and disables every field, so the owner cannot change them.
 */
export function NewsletterAwareSectionFieldGroup(props: ComponentProps<typeof SectionFieldGroup>) {
  const locked = useNewsletterLocked();
  const isNewsletter = props.section.type === "newsletter";

  if (!(locked && isNewsletter)) {
    return <SectionFieldGroup {...props} />;
  }

  return (
    <div className="space-y-4">
      <NewsletterLockedNotice />
      <fieldset disabled inert className="pointer-events-none opacity-60 [&_*]:cursor-not-allowed">
        <SectionFieldGroup {...props} />
      </fieldset>
    </div>
  );
}

/** Small label in the editor preview header, shown while the newsletter section is selected on a locked plan. */
export function NewsletterPreviewLockBadge({ show }: { show: boolean }) {
  const locked = useNewsletterLocked();
  if (!(locked && show)) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-md border bg-background px-2 py-0.5 text-xs font-medium">
      <Lock aria-hidden="true" className="h-3 w-3" />
      Locked on your plan
    </span>
  );
}
