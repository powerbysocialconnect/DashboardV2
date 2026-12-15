"use client";

import { useEffect, useState } from "react";
import { activeStoreFilter } from "@/lib/dashboard/activeStore";
import { createClient } from "@/lib/supabase/client";
import { ProjectChatWidget } from "@/components/dashboard/ProjectChatWidget";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Mail } from "lucide-react";
import { ContactChoicesCard } from "@/components/dashboard/ContactChoicesCard";

interface ContactMessageRow {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  subject: string;
  message: string;
  need_option?: string | null;
  created_at: string;
}

export default function DashboardMessagesPage() {
  const supabase = createClient();
  const [contactMessages, setContactMessages] = useState<ContactMessageRow[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(true);
  const [storeId, setStoreId] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return;
        const { data: store } = await supabase
          .from("stores")
          .select("id")
          .eq(...(await activeStoreFilter(user.id)))
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (!store?.id) return;
        setStoreId(store.id);
        const res = await fetch(`/api/dashboard/stores/${store.id}/contact-messages`);
        if (res.ok) {
          const json = await res.json();
          setContactMessages(json.messages || []);
        }
      } finally {
        setLoadingContacts(false);
      }
    }
    load();
  }, [supabase]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Messages</h1>
        <p className="text-sm text-muted-foreground">
          Direct thread with the PixeoCommerce team and enquiries submitted from your website contact form.
        </p>
      </div>
      <ProjectChatWidget mode="embedded" />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Mail className="h-4 w-4" />
            Website contact enquiries
          </CardTitle>
          <CardDescription>
            Messages sent by visitors through your site contact form.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loadingContacts ? (
            <p className="text-sm text-muted-foreground">Loading enquiries...</p>
          ) : contactMessages.length === 0 ? (
            <p className="text-sm text-muted-foreground">No website contact enquiries yet.</p>
          ) : (
            <div className="space-y-3">
              {contactMessages.map((msg) => (
                <div key={msg.id} className="rounded-lg border p-3 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium">
                      {msg.first_name} {msg.last_name !== "-" ? msg.last_name : ""}{" "}
                      <span className="font-normal text-muted-foreground">({msg.email})</span>
                    </p>
                    <span className="text-xs text-muted-foreground">
                      {new Date(msg.created_at).toLocaleString()}
                    </span>
                  </div>
                  {msg.need_option && (
                    <p className="text-sm">
                      <span className="text-muted-foreground">Needs: </span>
                      <span className="font-medium">{msg.need_option}</span>
                    </p>
                  )}
                  <p className="text-sm text-foreground whitespace-pre-wrap">{msg.message}</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {storeId && <ContactChoicesCard storeId={storeId} />}
    </div>
  );
}
