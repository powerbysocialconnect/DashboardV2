"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  CARD_DISMISSED_KEY,
  OWNER_APPLE_ICON_HREF,
  OWNER_APP_NAME,
  OWNER_MANIFEST_HREF,
  OWNER_THEME_COLOR,
  afterInstallPrompt,
  installMode,
  type InstallMode,
} from "@/lib/dashboard/homeScreen";
import { HomeScreenSheet, type HomeScreenVariant } from "./HomeScreenSheet";
import "./home-screen.css";

/** The one event Chrome on Android gives us to open the real install prompt. */
type InstallPromptEvent = Event & {
  prompt: () => Promise<{ outcome: "accepted" | "dismissed" }>;
};

type HomeScreenState = {
  /** True once the browser has been checked; before that nothing is shown (no flash). */
  ready: boolean;
  mode: InstallMode;
  /** Opened from the home screen: no browser bar, so screens need their own way back. */
  standalone: boolean;
  /** The small card on the dashboard home was closed on this phone. */
  cardDismissed: boolean;
  dismissCard: () => void;
  /** Android with a prompt: opens it. Anything else: opens the steps sheet. */
  addToHomeScreen: (variant: HomeScreenVariant) => void;
};

const HomeScreenContext = createContext<HomeScreenState>({
  ready: false,
  mode: "hidden",
  standalone: false,
  cardDismissed: true,
  dismissCard: () => {},
  addToHomeScreen: () => {},
});

export function useHomeScreen(): HomeScreenState {
  return useContext(HomeScreenContext);
}

function readStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const media = ["standalone", "fullscreen", "minimal-ui"].some(
    (m) => window.matchMedia(`(display-mode: ${m})`).matches
  );
  return media || (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function readDismissed(): boolean {
  try {
    return window.localStorage.getItem(CARD_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Wraps the owner dashboard. It is the only place that adds the manifest, the home screen icon and the
 * install prompt, so public sites and theme previews (which never render the dashboard) stay clean.
 * It listens from the first paint, because Chrome offers its install prompt only once.
 */
export function HomeScreenProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [standalone, setStandalone] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [hasPrompt, setHasPrompt] = useState(false);
  const [cardDismissed, setCardDismissed] = useState(true);
  const [userAgent, setUserAgent] = useState("");
  const [sheet, setSheet] = useState<{ variant: HomeScreenVariant } | null>(null);
  const promptRef = useRef<InstallPromptEvent | null>(null);

  useEffect(() => {
    setUserAgent(window.navigator.userAgent);
    setStandalone(readStandalone());
    setCardDismissed(readDismissed());
    setReady(true);

    const onPrompt = (event: Event) => {
      // Keep the event so the button can open the real prompt; the browser's own mini bar stays away.
      event.preventDefault();
      promptRef.current = event as InstallPromptEvent;
      setHasPrompt(true);
    };
    const onInstalled = () => {
      promptRef.current = null;
      setHasPrompt(false);
      setInstalled(true);
      setSheet(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    const media = window.matchMedia("(display-mode: standalone)");
    const onMedia = () => setStandalone(readStandalone());
    media.addEventListener("change", onMedia);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      media.removeEventListener("change", onMedia);
    };
  }, []);

  // Standalone only: let the page use the whole screen, and the CSS pad the notch and home bar.
  useEffect(() => {
    const root = document.documentElement;
    if (!standalone) {
      delete root.dataset.pcStandalone;
      return;
    }
    root.dataset.pcStandalone = "true";
    const viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    const before = viewport?.getAttribute("content") ?? null;
    if (viewport && before && !/viewport-fit=/.test(before)) {
      viewport.setAttribute("content", `${before}, viewport-fit=cover`);
    }
    return () => {
      delete root.dataset.pcStandalone;
      if (viewport && before !== null) viewport.setAttribute("content", before);
    };
  }, [standalone]);

  const mode: InstallMode = ready ? installMode({ userAgent, standalone, installed, hasPrompt }) : "hidden";

  const dismissCard = useCallback(() => {
    setCardDismissed(true);
    try {
      window.localStorage.setItem(CARD_DISMISSED_KEY, "1");
    } catch {
      // Private mode: it stays closed for this visit only.
    }
  }, []);

  const addToHomeScreen = useCallback(
    (variant: HomeScreenVariant) => {
      const event = promptRef.current;
      if (event) {
        // One prompt per event. A "no" from the owner shows nothing; tapping again later opens the steps.
        promptRef.current = null;
        setHasPrompt(false);
        event.prompt().then(
          (choice) => {
            if (afterInstallPrompt(choice.outcome) === "installed") setInstalled(true);
          },
          // The browser refused to show it: the steps are the only way left.
          () => setSheet({ variant })
        );
        return;
      }
      setSheet({ variant });
    },
    []
  );

  const value = useMemo<HomeScreenState>(
    () => ({ ready, mode, standalone, cardDismissed, dismissCard, addToHomeScreen }),
    [ready, mode, standalone, cardDismissed, dismissCard, addToHomeScreen]
  );

  return (
    <HomeScreenContext.Provider value={value}>
      {/* React moves these into the page head. They exist only while the dashboard is on screen. */}
      <link rel="manifest" href={OWNER_MANIFEST_HREF} />
      <link rel="apple-touch-icon" href={OWNER_APPLE_ICON_HREF} />
      <meta name="theme-color" content={OWNER_THEME_COLOR} />
      <meta name="mobile-web-app-capable" content="yes" />
      <meta name="apple-mobile-web-app-capable" content="yes" />
      <meta name="apple-mobile-web-app-title" content={OWNER_APP_NAME} />
      <meta name="apple-mobile-web-app-status-bar-style" content="default" />
      {children}
      {sheet ? <HomeScreenSheet mode={mode} variant={sheet.variant} onClose={() => setSheet(null)} /> : null}
    </HomeScreenContext.Provider>
  );
}
