import { Badge } from "@/components/ui/badge";
import type { StoreStatus } from "@/types/database";

// Pastel pill classes live in app/admin/admin.css (.admin-theme .pill-*).
const statusConfig: Record<StoreStatus, { label: string; variant: "default" | "secondary" | "destructive" | "outline"; pill: string }> = {
  draft: { label: "Draft", variant: "secondary", pill: "pill-draft" },
  vision_submitted: { label: "Vision Submitted", variant: "outline", pill: "pill-new" },
  building: { label: "Building", variant: "default", pill: "pill-building" },
  review_ready: { label: "Review Ready", variant: "default", pill: "pill-review" },
  live: { label: "Live", variant: "default", pill: "pill-live" },
  maintenance: { label: "Maintenance", variant: "secondary", pill: "pill-maintenance" },
  disabled: { label: "Disabled", variant: "destructive", pill: "pill-disabled" },
};

export function StoreStatusBadge({ status }: { status: StoreStatus }) {
  const config = statusConfig[status] || { label: status, variant: "secondary" as const, pill: "pill-draft" };
  return (
    <Badge variant={config.variant} className={config.pill}>
      {config.label}
    </Badge>
  );
}
