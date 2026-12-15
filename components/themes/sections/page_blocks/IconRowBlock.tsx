"use client";

import React from "react";
import {
  Award,
  BadgeCheck,
  CheckCircle2,
  Clock,
  CreditCard,
  Droplets,
  Flame,
  Gift,
  Globe,
  Headphones,
  Heart,
  Leaf,
  Lock,
  Mail,
  MapPin,
  Moon,
  Package,
  Phone,
  Recycle,
  RotateCcw,
  Scissors,
  ShieldCheck,
  Smile,
  Sparkles,
  Star,
  Sun,
  ThumbsUp,
  Truck,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { PageSection } from "@/types/database";
import { cn } from "@/lib/utils";
import { readIconRow, type IconRowIconId } from "@/lib/pages/parts/iconRow";
import { useStorefrontOptional } from "@/components/themes/shared/ThemeFrame";

const GLYPHS: Record<IconRowIconId, LucideIcon> = {
  truck: Truck,
  package: Package,
  "rotate-ccw": RotateCcw,
  "shield-check": ShieldCheck,
  headphones: Headphones,
  star: Star,
  leaf: Leaf,
  heart: Heart,
  "badge-check": BadgeCheck,
  "credit-card": CreditCard,
  gift: Gift,
  clock: Clock,
  "map-pin": MapPin,
  phone: Phone,
  mail: Mail,
  sparkles: Sparkles,
  "thumbs-up": ThumbsUp,
  award: Award,
  lock: Lock,
  globe: Globe,
  wrench: Wrench,
  zap: Zap,
  recycle: Recycle,
  smile: Smile,
  "check-circle": CheckCircle2,
  flame: Flame,
  sun: Sun,
  moon: Moon,
  droplets: Droplets,
  scissors: Scissors,
};

export function IconRowGlyph({ id, className }: { id: string; className?: string }) {
  const Glyph = GLYPHS[id as IconRowIconId] || Star;
  return <Glyph className={className} aria-hidden="true" />;
}

const GRID_BY_COUNT: Record<number, string> = {
  2: "mx-auto grid max-w-3xl grid-cols-1 gap-8 sm:grid-cols-2 sm:gap-10",
  3: "mx-auto grid max-w-5xl grid-cols-1 gap-8 sm:grid-cols-3",
  4: "mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-4 md:gap-8",
};

/**
 * Icons with text: 2 to 4 icon, title and line rows. Text colour comes from the
 * theme so it stays readable on any background. Empty rows are never rendered.
 */
export function IconRowBlock({ section }: { section: PageSection & Record<string, any> }) {
  const isPreview = Boolean(useStorefrontOptional()?.isPreview);
  const items = readIconRow(section);
  const visible = items.filter((item) => item.title || item.text);
  if (visible.length === 0) return null;

  return (
    <section className="w-full bg-[var(--pc-bg,#ffffff)]">
      <div className="mx-auto max-w-[1400px] px-6 py-12 md:px-[54px] md:py-16">
        <ul
          role="list"
          data-editor-repeater={isPreview ? "items" : undefined}
          className={cn(GRID_BY_COUNT[visible.length] || GRID_BY_COUNT[3])}
        >
          {visible.map((item, index) => (
            <li
              key={index}
              data-editor-block={isPreview ? String(index) : undefined}
              className="flex min-w-0 flex-col items-center text-center"
            >
              <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--pc-accent,#141312)_12%,transparent)] text-[var(--pc-accent,#141312)]">
                <IconRowGlyph id={item.icon} className="h-6 w-6" />
              </span>
              {item.title && (
                <h3
                  data-editor-field={isPreview ? "title" : undefined}
                  className="pc-heading break-words text-xs font-bold uppercase tracking-[0.14em] text-[var(--pc-text,#1a1a1a)]"
                >
                  {item.title}
                </h3>
              )}
              {item.text && (
                <p
                  data-editor-field={isPreview ? "text" : undefined}
                  className="mt-1.5 max-w-[22rem] break-words text-sm leading-relaxed text-[var(--pc-muted,#6B625D)]"
                >
                  {item.text}
                </p>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
