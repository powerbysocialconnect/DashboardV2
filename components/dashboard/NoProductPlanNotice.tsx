import Link from "next/link";
import { MessageSquare, PackageX } from "lucide-react";
import { ui } from "@/components/dashboard/dashboard-shell";

export function NoProductPlanNotice() {
  return (
    <section
      data-testid="no-product-plan"
      aria-labelledby="no-product-plan-title"
      className="flex flex-col gap-4 rounded-xl border border-[#E8C46B] bg-[#FFF8E5] p-5 sm:flex-row sm:items-center sm:p-6"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#E8C46B] bg-white text-[#7A5A0B]">
        <PackageX className="h-5 w-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 id="no-product-plan-title" className="text-base font-semibold text-[#141312]">
          A plan is needed to add products
        </h2>
        <p className="mt-1 max-w-[65ch] text-sm text-[#4A433E]">
          Your shop doesn&apos;t have a plan that includes products yet. Contact us to choose a plan.
        </p>
      </div>
      <Link href="/dashboard/messages" className={`${ui.primary} shrink-0 justify-center`}>
        <MessageSquare className="h-4 w-4" aria-hidden="true" /> Contact us
      </Link>
    </section>
  );
}
