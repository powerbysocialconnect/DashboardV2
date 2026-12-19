/** Window event sent when a "Watch how" help video opens or closes. */
export const HELP_VIDEO_STATE_EVENT = "pixeo:help-video-state";

export interface HelpVideoStateDetail {
  open: boolean;
}

type EventTargetLike = Pick<EventTarget, "dispatchEvent" | "addEventListener" | "removeEventListener">;

function defaultTarget(): EventTargetLike | undefined {
  return typeof window === "undefined" ? undefined : window;
}

/** Tell other editor UI (for example the first-visit tour) that a help video is open or closed. */
export function announceHelpVideoState(open: boolean, target: EventTargetLike | undefined = defaultTarget()) {
  target?.dispatchEvent(new CustomEvent<HelpVideoStateDetail>(HELP_VIDEO_STATE_EVENT, { detail: { open } }));
}

/** Listen for help video open/close. Returns an unsubscribe function. */
export function subscribeHelpVideoState(
  listener: (open: boolean) => void,
  target: EventTargetLike | undefined = defaultTarget(),
): () => void {
  if (!target) return () => {};
  const handler = (event: Event) => {
    const detail = (event as CustomEvent<HelpVideoStateDetail>).detail;
    listener(Boolean(detail?.open));
  };
  target.addEventListener(HELP_VIDEO_STATE_EVENT, handler);
  return () => target.removeEventListener(HELP_VIDEO_STATE_EVENT, handler);
}
