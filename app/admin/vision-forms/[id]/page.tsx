"use client";

import { normalizePlanName } from "@/lib/plans/normalizePlanName";

import { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { AlertCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { normalizeInspirationUrls, normalizeSocialLinks } from "@/lib/vision/socialLinks";
import { resolveVisionTarget, visionPlanMismatch } from "@/lib/stores/visionTarget";
import { siteWords } from "@/lib/dashboard/siteWords";
import { isSiteModeStore, isSitePlanName } from "@/lib/themes/siteMode";
import type {
  VisionForm,
  VisionFormStatus,
  Profile,
  Store,
} from "@/types/database";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

const STATUSES: VisionFormStatus[] = [
  "new",
  "assigned",
  "building",
  "ready_for_review",
  "launched",
  "archived",
];

const statusVariant: Record<VisionFormStatus, "default" | "secondary" | "destructive" | "outline"> = {
  new: "default",
  assigned: "secondary",
  building: "outline",
  ready_for_review: "default",
  launched: "secondary",
  archived: "destructive",
};

export default function VisionFormDetailPage() {
  const params = useParams<{ id: string }>();
  const supabase = createClient();

  const [form, setForm] = useState<VisionForm | null>(null);
  const [admins, setAdmins] = useState<Profile[]>([]);
  const [ownerSites, setOwnerSites] = useState<Store[]>([]);
  const [siteUpdating, setSiteUpdating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [generateDialogOpen, setGenerateDialogOpen] = useState(false);
  const [notes, setNotes] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [assignUpdating, setAssignUpdating] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: visionData, error: visionError } = await supabase
        .from("vision_forms")
        .select("*")
        .eq("id", params.id)
        .single();

      if (visionError) throw visionError;
      setForm(visionData);

      const { data: adminData } = await supabase
        .from("profiles")
        .select("*")
        .eq("is_admin", true)
        .order("full_name");

      setAdmins(adminData || []);

      if (visionData?.user_id) {
        const { data: siteData, error: siteError } = await supabase
          .from("stores")
          .select("*")
          .eq("owner_id", visionData.user_id)
          .order("name");

        if (siteError) throw new Error("Could not check the owner's sites.");
        setOwnerSites(siteData || []);
      } else {
        setOwnerSites([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load vision form");
    } finally {
      setLoading(false);
    }
  }, [supabase, params.id]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // The same rule the build uses, so the page always names the site that gets built.
  const target = form ? resolveVisionTarget(form, ownerSites) : null;
  const associatedStore = target && "site" in target ? target.site : null;
  const mustChoose = target?.kind === "choose";
  const inTrash = target?.kind === "trashed";
  const openSites = ownerSites.filter((site) => site.public_status !== "trashed");
  const mismatch =
    form && target?.kind === "site" ? visionPlanMismatch(form, target.site, ownerSites) : null;
  const words = siteWords(
    associatedStore ? isSiteModeStore(associatedStore) : isSitePlanName(form?.plan_name)
  );
  // Buttons say "website" when the form or its site is one, also when the two do not match.
  const buttonWords = siteWords(
    isSitePlanName(form?.plan_name) || (associatedStore !== null && isSiteModeStore(associatedStore))
  );

  async function handleSiteChange(siteId: string) {
    if (!form) return;
    setSiteUpdating(true);
    try {
      // The database refuses a site of another owner and keeps the form's address in step.
      const { data, error: updateError } = await supabase
        .from("vision_forms")
        .update({ store_id: siteId })
        .eq("id", form.id)
        .select("store_id, subdomain")
        .single();

      if (updateError) throw updateError;
      setForm((current) => (current ? { ...current, ...data } : current));
    } catch {
      alert("The site could not be saved. Please try again.");
    } finally {
      setSiteUpdating(false);
    }
  }

  async function handleStatusChange(newStatus: VisionFormStatus) {
    if (!form) return;
    if (newStatus === "launched" && mustChoose) {
      alert("This owner has more than one site. Choose which one this form is for, then launch it.");
      return;
    }
    if (newStatus === "launched" && inTrash) {
      alert(`This ${words.site} is in the trash. Restore it before you launch it.`);
      return;
    }
    if (newStatus === "launched" && mismatch) {
      alert(mismatch);
      return;
    }
    setStatusUpdating(true);
    try {
      if (newStatus === "launched") {
        // The server checks the site again and puts only that one live.
        const response = await fetch(`/api/admin/vision-forms/${form.id}/launch`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ storeId: associatedStore?.id }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Failed to launch");
        if (data.store) {
          setOwnerSites((sites) =>
            sites.map((site) => (site.id === data.store.id ? { ...site, ...data.store } : site))
          );
        }
      } else {
        const { error: updateError } = await supabase
          .from("vision_forms")
          .update({ status: newStatus })
          .eq("id", form.id);
        if (updateError) throw updateError;
      }

      setForm({ ...form, status: newStatus });
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to update status");
    } finally {
      setStatusUpdating(false);
    }
  }

  async function handleAssign(adminId: string) {
    if (!form) return;
    setAssignUpdating(true);
    try {
      const { error: updateError } = await supabase
        .from("vision_forms")
        .update({ assigned_to: adminId, status: form.status === "new" ? "assigned" : form.status })
        .eq("id", form.id);

      if (updateError) throw updateError;
      setForm({
        ...form,
        assigned_to: adminId,
        status: form.status === "new" ? "assigned" : form.status,
      });
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to assign");
    } finally {
      setAssignUpdating(false);
    }
  }

  async function handleGenerate() {
    if (!form) return;
    setGenerating(true);
    try {
      const response = await fetch("/api/admin/generate-store", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visionFormId: form.id, storeId: associatedStore?.id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to generate the setup");

      setGenerateDialogOpen(false);
      await fetchData();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to generate the setup");
    } finally {
      setGenerating(false);
    }
  }

  async function handleSaveNotes() {
    if (!form) return;
    setSavingNotes(true);
    try {
      await supabase.from("store_admin_actions").insert({
        store_id: associatedStore?.id || form.id,
        action: "vision_form_note",
        details: { note: notes, vision_form_id: form.id },
        performed_by: (await supabase.auth.getUser()).data.user?.id || "",
      });
      setNotes("");
    } catch {
      alert("Failed to save note");
    } finally {
      setSavingNotes(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-9 w-80" />
        <div className="grid gap-6 md:grid-cols-2">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
        <Skeleton className="h-40" />
      </div>
    );
  }

  if (error || !form) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-20">
        <p className="text-destructive text-lg">{error || "Vision form not found"}</p>
        <Button asChild variant="outline">
          <Link href="/admin/vision-forms">Back to Queue</Link>
        </Button>
      </div>
    );
  }

  const socialLinks = normalizeSocialLinks(form.social_links);
  const inspirationUrls = normalizeInspirationUrls(form.inspiration_urls);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold tracking-tight">{form.brand_name}</h1>
            <Badge variant={statusVariant[form.status]}>
              {form.status.replace(/_/g, " ")}
            </Badge>
          </div>
          <p className="text-muted-foreground mt-1">
            Submitted {new Date(form.created_at).toLocaleDateString()} &middot;{" "}
            {form.subdomain ? `${form.subdomain}.pixeocommerce.com` : "No subdomain set"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/vision-forms">Back to Queue</Link>
          </Button>
          {associatedStore && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/admin/stores/${associatedStore.id}`}>
                View {buttonWords.Site}
              </Link>
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {/* Status & Assignment Controls */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Controls</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium">Status</label>
              <Select
                value={form.status}
                onValueChange={(v) => handleStatusChange(v as VisionFormStatus)}
                disabled={statusUpdating}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s.replace(/_/g, " ")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium">Assign To</label>
              <Select
                value={form.assigned_to || "unassigned"}
                onValueChange={(v) => handleAssign(v)}
                disabled={assignUpdating}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Unassigned" />
                </SelectTrigger>
                <SelectContent>
                  {admins.map((admin) => (
                    <SelectItem key={admin.id} value={admin.id}>
                      {admin.full_name || admin.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {inTrash && (
              <p className="text-sm text-muted-foreground">
                {associatedStore?.name} is in the trash. Restore it before you build on it.
              </p>
            )}

            {(openSites.length > 1 || (inTrash && openSites.length > 0)) && (
              <div>
                <label htmlFor="vision-site" className="mb-1.5 block text-sm font-medium">
                  Site to build on
                </label>
                <Select
                  value={target?.kind === "site" ? target.site.id : ""}
                  onValueChange={handleSiteChange}
                  disabled={siteUpdating || generating}
                >
                  <SelectTrigger
                    id="vision-site"
                    aria-describedby="vision-site-help"
                    className="h-auto min-h-10 w-full py-2 [&>span]:line-clamp-none [&>span]:min-w-0"
                  >
                    <SelectValue placeholder="Choose a site" />
                  </SelectTrigger>
                  <SelectContent>
                    {openSites.map((site) => (
                      <SelectItem key={site.id} value={site.id}>
                        <span className="flex min-w-0 flex-col text-left">
                          <span className="truncate">
                            {site.name} ({siteWords(isSiteModeStore(site)).site})
                          </span>
                          <span className="truncate text-xs text-muted-foreground">
                            {site.subdomain}.pixeocommerce.com
                          </span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p id="vision-site-help" className="mt-1.5 text-xs text-muted-foreground">
                  {mustChoose
                    ? `This owner has ${openSites.length} sites and the form does not say which one it is for. Choose one to continue.`
                    : inTrash
                    ? "Or choose another of this owner's sites."
                    : `This owner has ${openSites.length} sites. Only this one changes when you generate or launch.`}
                </p>
              </div>
            )}

            <Separator />

            {mismatch && (
              <div id="vision-plan-mismatch" role="alert" className="flex gap-2.5 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-medium">{mismatch}</p>
                  <p className="mt-0.5 break-words text-muted-foreground">
                    {associatedStore?.name} is a {words.site}, so building this form on it is blocked.
                  </p>
                </div>
              </div>
            )}

            <Dialog open={generateDialogOpen} onOpenChange={(open) => {
              if (!generating) setGenerateDialogOpen(open);
            }}>
              <DialogTrigger asChild>
                <Button
                  className="w-full"
                  disabled={mustChoose || inTrash || Boolean(mismatch) || siteUpdating}
                  aria-describedby={mismatch ? "vision-plan-mismatch" : undefined}
                >
                  Generate {buttonWords.Site} Setup
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{associatedStore ? `Replace the setup of ${associatedStore.name}?` : `Generate ${words.site} setup?`}</DialogTitle>
                  <DialogDescription>
                    {associatedStore
                      ? `This replaces the name, logo, theme settings, and homepage layout for this ${words.site} (${associatedStore.subdomain}.pixeocommerce.com) using this vision form.`
                      : `This owner has no site yet, so this creates a ${words.site} from the vision form.`}{" "}
                    The vision form moves to Building, and default onboarding tasks are added.
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <Button
                    variant="outline"
                    onClick={() => setGenerateDialogOpen(false)}
                    disabled={generating}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant={associatedStore ? "destructive" : "default"}
                    onClick={handleGenerate}
                    disabled={generating}
                  >
                    {generating ? "Generating…" : associatedStore ? "Replace and generate" : `Generate ${words.site}`}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </CardContent>
        </Card>

        {/* Brand & Business Info */}
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle className="text-lg">Brand Information</CardTitle>
            <CardDescription>Details provided in the vision form</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <InfoField label="Brand Name" value={form.brand_name} />
              <InfoField label="Subdomain" value={form.subdomain} />
              <InfoField label="Brand Style" value={form.brand_style} />
              <InfoField label="Business Category" value={form.business_category} />
              <InfoField label="Website Category" value={form.website_category} />
              <InfoField label="Plan" value={normalizePlanName(form.plan_name ?? null).label} />
            </div>

            {form.business_description && (
              <div>
                <p className="text-sm font-medium text-muted-foreground mb-1">
                  Business Description
                </p>
                <p className="text-sm leading-relaxed">{form.business_description}</p>
              </div>
            )}

            {form.website_details && (
              <div>
                <p className="text-sm font-medium text-muted-foreground mb-1">
                  Website Details
                </p>
                <p className="text-sm leading-relaxed">{form.website_details}</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Logo Preview */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Logo</CardTitle>
          </CardHeader>
          <CardContent>
            {form.logo_url ? (
              <div className="flex items-center justify-center rounded-lg border bg-muted/30 p-6">
                <img
                  src={form.logo_url}
                  alt={`${form.brand_name} logo`}
                  className="max-h-40 max-w-full object-contain"
                />
              </div>
            ) : (
              <div className="flex h-40 items-center justify-center rounded-lg border bg-muted/30">
                <p className="text-sm text-muted-foreground">No logo uploaded</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Social & Inspiration */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Links & Inspiration</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {socialLinks.length > 0 && (
              <div>
                <p className="text-sm font-medium text-muted-foreground mb-2">Social Links</p>
                <div className="space-y-1">
                  {socialLinks.map(({ platform, url }, i) => (
                    <div key={i} className="flex items-center gap-2 text-sm">
                      <span className="capitalize font-medium w-24">{platform}</span>
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary hover:underline truncate"
                      >
                        {url}
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {inspirationUrls.length > 0 && (
              <div>
                <p className="text-sm font-medium text-muted-foreground mb-2">
                  Inspiration URLs
                </p>
                <ul className="space-y-1">
                  {inspirationUrls.map((url, i) => (
                    <li key={i}>
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm text-primary hover:underline truncate block"
                      >
                        {url}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {socialLinks.length === 0 && inspirationUrls.length === 0 && (
              <p className="text-sm text-muted-foreground">No links provided</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Notes Section */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Admin Notes</CardTitle>
          <CardDescription>Add internal notes about this vision form</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex gap-3">
            <textarea
              className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              placeholder="Add a note..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <div className="mt-3 flex justify-end">
            <Button
              size="sm"
              onClick={handleSaveNotes}
              disabled={!notes.trim() || savingNotes}
            >
              {savingNotes ? "Saving..." : "Save Note"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function InfoField({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <p className="text-sm font-medium text-muted-foreground">{label}</p>
      <p className="text-sm mt-0.5">{value || "—"}</p>
    </div>
  );
}
