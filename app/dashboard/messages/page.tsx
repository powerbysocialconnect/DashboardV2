"use client";

import { ProjectChatWidget } from "@/components/dashboard/ProjectChatWidget";

export default function DashboardMessagesPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Messages</h1>
        <p className="text-sm text-muted-foreground">
          Direct thread with the PixeoCommerce team for store requests, design tweaks, and support.
        </p>
      </div>
      <ProjectChatWidget mode="embedded" />
    </div>
  );
}
