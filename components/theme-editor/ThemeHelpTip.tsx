"use client";

import { HelpCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { getThemeEditorHelp } from "@/lib/theme-editor/helpContent";

export interface ThemeHelpTipProps {
  tipKey: string;
  className?: string;
}

export function ThemeHelpTip({ tipKey, className }: ThemeHelpTipProps) {
  const content = getThemeEditorHelp(tipKey);
  if (!content) return null;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={className}
          aria-label={`Help: ${content.title}`}
        >
          <HelpCircle aria-hidden="true" className="h-4 w-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="space-y-1.5">
        <h3 className="text-sm font-semibold">{content.title}</h3>
        <p className="text-sm leading-relaxed text-muted-foreground">{content.text}</p>
      </PopoverContent>
    </Popover>
  );
}
