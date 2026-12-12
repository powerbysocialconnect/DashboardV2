import type { ThemeEditorHelpKey } from "@/lib/theme-editor/helpContent";

export interface ThemeHelpVideo {
  /** Public path to the MP4 clip. */
  src: string;
  /** Public path to the still shown in place of the clip if it cannot load. */
  poster: string;
  /** Three to five short numbered steps in plain words. */
  steps: readonly string[];
}

/**
 * Tip keys that have a "Watch how" clip. A tip without an entry here looks
 * exactly as it does without a clip.
 */
export const THEME_HELP_VIDEOS: Partial<Record<ThemeEditorHelpKey, ThemeHelpVideo>> = {
  "section.hero": {
    src: "/help-videos/change-main-picture.mp4",
    poster: "/help-videos/change-main-picture-poster.png",
    steps: [
      "Open the home page in the theme editor.",
      "Pick Main banner from the parts list, or click the picture in the preview.",
      "Under Banner picture, choose Replace.",
      "Pick a wide photo from your files and confirm.",
      "Choose Publish changes to put it on your live store.",
    ],
  },
};

export function getThemeHelpVideo(key: string): ThemeHelpVideo | undefined {
  return Object.prototype.hasOwnProperty.call(THEME_HELP_VIDEOS, key)
    ? THEME_HELP_VIDEOS[key as ThemeEditorHelpKey]
    : undefined;
}
