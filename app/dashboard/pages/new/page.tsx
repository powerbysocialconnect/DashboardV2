"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { PageEditor } from "@/components/dashboard/pages/PageEditor";

function NewPage() {
  const title = useSearchParams().get("title") || "";
  return <PageEditor initialTitle={title} />;
}

export default function NewPageRoute() {
  return (
    <Suspense fallback={null}>
      <NewPage />
    </Suspense>
  );
}
