"use client";

import { use } from "react";
import { PageEditor } from "@/components/dashboard/pages/PageEditor";

export default function EditPageRoute({ params }: { params: Promise<{ pageId: string }> }) {
  const { pageId } = use(params);
  return <PageEditor pageId={pageId} />;
}
