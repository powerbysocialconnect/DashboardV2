import Link from "next/link";
import { Mail } from "lucide-react";
import { ui } from "@/components/dashboard/dashboard-shell";
import type { SiteWords } from "@/lib/dashboard/siteWords";

/**
 * Home-page alert for unread website contact enquiries. Renders nothing at 0.
 * `words` comes from useSiteWords: "website" and "visitors" on websites, "store" and "shoppers" on shops.
 */
export function NewMessagesCard({ count, words }: { count: number; words: SiteWords }) {
  if (!(count > 0)) return null;
  const site = words.site;

  return (
    <section
      aria-labelledby="new-messages-title"
      className={`${ui.panel} mb-6 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6`}
    >
      <div className="flex min-w-0 items-start gap-3">
        <Mail className="mt-1 h-5 w-5 shrink-0" aria-hidden="true" />
        <div className="min-w-0">
          <h2 id="new-messages-title" className={ui.subheading}>
            You have {count} new {count === 1 ? "message" : "messages"} from your {site}
          </h2>
          <p className={`mt-1 text-sm ${ui.muted}`}>
            {count === 1
              ? `A ${words.person} sent this through your ${site} contact form.`
              : `${words.People} sent these through your ${site} contact form.`}
          </p>
        </div>
      </div>
      <Link href="/dashboard/messages#website-enquiries" className={`${ui.primary} shrink-0`}>
        Read messages
      </Link>
    </section>
  );
}
