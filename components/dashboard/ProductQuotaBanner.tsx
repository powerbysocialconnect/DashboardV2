"use client";

import Link from "next/link";
import { AlertTriangle, Sparkles, Infinity as InfinityIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import type { StoreEntitlements } from "@/lib/billing/enforcement";

interface ProductQuotaBannerProps {
  entitlements: StoreEntitlements | null;
}

export function ProductQuotaBanner({ entitlements }: ProductQuotaBannerProps) {
  if (!entitlements) return null;

  const {
    displayName,
    maxProducts,
    currentProducts,
    isAtLimit,
    isNearLimit,
    recommendedUpgrade,
  } = entitlements;

  const isUnlimited = maxProducts === null;
  const percent = isUnlimited
    ? 0
    : Math.min(100, Math.round((currentProducts / Math.max(1, maxProducts)) * 100));

  return (
    <Card
      className={
        isAtLimit
          ? "border-destructive/50 bg-destructive/5"
          : isNearLimit
          ? "border-amber-500/40 bg-amber-50/50 dark:bg-amber-950/20"
          : ""
      }
    >
      <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant="secondary">{displayName}</Badge>
            <span className="text-sm font-medium">
              {isUnlimited ? (
                <span className="inline-flex items-center gap-1">
                  {currentProducts} products · <InfinityIcon className="h-4 w-4" /> Unlimited
                </span>
              ) : (
                `${currentProducts} / ${maxProducts} products used`
              )}
            </span>
            {isAtLimit && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-destructive">
                <AlertTriangle className="h-3.5 w-3.5" />
                Plan limit reached
              </span>
            )}
          </div>

          {!isUnlimited && <Progress value={percent} className="h-2 max-w-md" />}

          {isAtLimit && (
            <p className="text-xs text-muted-foreground">
              You have reached your {displayName} limit of {maxProducts} products.
              {recommendedUpgrade
                ? ` Upgrade to ${recommendedUpgrade.replace("-", " ")} to add more products.`
                : " Upgrade your plan to add more products."}
            </p>
          )}
        </div>

        {(isAtLimit || isNearLimit) && (
          <Button asChild size="sm" variant={isAtLimit ? "default" : "outline"}>
            <Link href="/dashboard/billing">
              <Sparkles className="mr-1.5 h-3.5 w-3.5" />
              Upgrade Plan
            </Link>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
