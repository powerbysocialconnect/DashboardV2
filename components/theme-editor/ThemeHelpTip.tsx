"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { HelpCircle, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { getThemeEditorHelp } from "@/lib/theme-editor/helpContent";
import { getThemeHelpVideo, type ThemeHelpVideo } from "@/lib/theme-editor/helpVideos";
import { announceHelpVideoState } from "@/lib/theme-editor/helpVideoEvents";
import { liveSiteWords } from "@/lib/themes/liveSiteWord";

export interface ThemeHelpTipProps {
  tipKey: string;
  /** The theme being edited; a stall theme says "live stall" in its help text. */
  themeCode?: string;
  className?: string;
}

export function ThemeHelpTip({ tipKey, className, themeCode }: ThemeHelpTipProps) {
  const raw = getThemeEditorHelp(tipKey);
  const content = raw && themeCode ? { ...raw, text: liveSiteWords(raw.text, themeCode) } : raw;
  const video = getThemeHelpVideo(tipKey);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!videoOpen) return;
    announceHelpVideoState(true);
    return () => announceHelpVideoState(false);
  }, [videoOpen]);

  if (!content) return null;

  return (
    <>
      <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
        <PopoverTrigger asChild>
          <Button
            ref={triggerRef}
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
          {video ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-2 w-full"
              onClick={() => {
                setPopoverOpen(false);
                setVideoOpen(true);
              }}
            >
              <Play aria-hidden="true" className="h-4 w-4" />
              Watch how
            </Button>
          ) : null}
        </PopoverContent>
      </Popover>
      {video ? (
        <HelpVideoDialog
          open={videoOpen}
          onOpenChange={setVideoOpen}
          title={content.title}
          video={video}
          returnFocusRef={triggerRef}
        />
      ) : null}
    </>
  );
}

function usePrefersReducedMotion(): boolean {
  const [reduce, setReduce] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduce(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  return reduce;
}

interface HelpVideoDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  video: ThemeHelpVideo;
  returnFocusRef: RefObject<HTMLButtonElement | null>;
}

function HelpVideoDialog({
  open,
  onOpenChange,
  title,
  video,
  returnFocusRef,
}: HelpVideoDialogProps) {
  const reduceMotion = usePrefersReducedMotion();
  const [videoFailed, setVideoFailed] = useState(false);

  // A transient failure on an earlier open must not stick to later opens.
  useEffect(() => {
    if (open) setVideoFailed(false);
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto sm:max-w-[860px]"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          returnFocusRef.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="sr-only">
            A short video with numbered steps.
          </DialogDescription>
        </DialogHeader>
        <div className="flex min-w-0 flex-col gap-5">
          <div className="order-2 min-w-0 md:order-1">
            {videoFailed ? (
              <img
                src={video.poster}
                alt=""
                className="w-full rounded-md border border-border bg-muted"
              />
            ) : (
              <video
                src={video.src}
                poster={video.poster}
                controls
                muted
                loop
                playsInline
                autoPlay={!reduceMotion}
                preload="metadata"
                onError={() => setVideoFailed(true)}
                className="w-full rounded-md border border-border bg-muted"
              />
            )}
          </div>
          <ol className="order-1 min-w-0 list-decimal space-y-2 pl-5 text-sm leading-relaxed md:order-2">
            {video.steps.map((step) => (
              <li key={step} className="break-words">
                {step}
              </li>
            ))}
          </ol>
        </div>
      </DialogContent>
    </Dialog>
  );
}
