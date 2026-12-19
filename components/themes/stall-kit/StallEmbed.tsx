"use client";

import React from "react";
import { StallPlayIcon } from "./StallIcons";

export interface ResolvedEmbed {
  provider: "spotify" | "soundcloud" | "youtube";
  iframeSrc: string;
  height: number;
}

/**
 * Safely parse Spotify, SoundCloud, or YouTube URLs into embeddable iframe sources.
 */
export function parseStallMediaEmbed(rawUrl: string | null | undefined, accent = ""): ResolvedEmbed | null {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  const host = parsed.hostname.replace(/^www\./, "").toLowerCase();

  // Spotify: open.spotify.com/(track|album|playlist|artist)/<id>
  if (host === "open.spotify.com") {
    const m = parsed.pathname.match(/^\/(track|album|playlist|artist|episode)\/([a-zA-Z0-9]+)/);
    if (m) {
      return {
        provider: "spotify",
        iframeSrc: `https://open.spotify.com/embed/${m[1]}/${m[2]}?utm_source=generator`,
        height: m[1] === "track" || m[1] === "episode" ? 152 : 352,
      };
    }
  }

  // YouTube: youtube.com/watch?v=... or youtu.be/<id>
  if (host === "youtube.com" || host === "m.youtube.com") {
    const id = parsed.searchParams.get("v");
    if (id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
      return {
        provider: "youtube",
        iframeSrc: `https://www.youtube-nocookie.com/embed/${id}`,
        height: 315,
      };
    }
  }
  if (host === "youtu.be") {
    const id = parsed.pathname.replace(/^\//, "").split("/")[0];
    if (id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
      return {
        provider: "youtube",
        iframeSrc: `https://www.youtube-nocookie.com/embed/${id}`,
        height: 315,
      };
    }
  }

  // SoundCloud
  if (host === "soundcloud.com" || host === "m.soundcloud.com") {
    return {
      provider: "soundcloud",
      iframeSrc: `https://w.soundcloud.com/player/?url=${encodeURIComponent(parsed.toString())}${/^#[0-9a-f]{6}$/i.test(accent) ? `&color=%23${accent.slice(1)}` : ""}&auto_play=false&show_teaser=false`,
      height: 166,
    };
  }

  return null;
}

const PROVIDER_GLYPHS: Record<ResolvedEmbed["provider"], string> = {
  spotify:
    "M12 1a11 11 0 1 0 0 22 11 11 0 0 0 0-22Zm4.8 16.1a.8.8 0 0 1-1.1.3c-2.8-1.7-6.2-2.1-10.2-1.2a.8.8 0 1 1-.4-1.6c4.4-1 8.2-.5 11.4 1.4.4.2.5.7.3 1.1Zm1.5-3.3a1 1 0 0 1-1.4.3c-3.2-2-8-2.5-11.7-1.4a1 1 0 0 1-.6-1.9c4.3-1.3 9.7-.6 13.4 1.6.5.3.6.9.3 1.4Zm.1-3.5C14.7 8 8.5 7.8 5 8.9a1.2 1.2 0 0 1-.7-2.3c4.1-1.2 10.9-1 15.4 1.6a1.2 1.2 0 0 1-1.3 2.1Z",
  youtube: "M3 6.5C3 5.1 4.1 4 5.5 4h13C19.900 4 21 5.100 21 6.500v11c0 1.400-1.100 2.500-2.500 2.500h-13C4.100 20 3 18.900 3 17.500zM10 8.500v7l6-3.500z",
  soundcloud: "M2 12h1.500v6H2zm3-2h1.500v8H5zm3-3h1.500v11H8zm3-2h1.500v13H11zm3 0c3 0 4.700 2 5 4.500 1.800 0 3 1.400 3 3.200C22 16.600 20.600 18 18.800 18H14z",
};

/** The seller's track or video. Before they add a link, a still picture of what one looks like. */
export function StallEmbed({
  embedUrl,
  accent,
  sample,
}: {
  embedUrl: string;
  accent: string;
  sample: { cover: string; label: string; title: string; artist: string } | null;
}) {
  const resolved = parseStallMediaEmbed(embedUrl, accent);
  if (resolved) {
    return (
      <div className="pc-stall-embed-iframe">
        <iframe
          src={resolved.iframeSrc}
          height={resolved.height}
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          loading="lazy"
          title={`${resolved.provider === "youtube" ? "YouTube" : resolved.provider === "spotify" ? "Spotify" : "SoundCloud"} player`}
        />
      </div>
    );
  }
  if (!sample?.title) return null;

  const provider = /youtube/i.test(sample.label) ? "youtube" : /soundcloud/i.test(sample.label) ? "soundcloud" : "spotify";
  return (
    <div className="pc-stall-player">
      {sample.cover ? <img src={sample.cover} alt="" /> : null}
      <div className="pc-stall-player-meta">
        <small>{sample.label}</small>
        <strong>{sample.title}</strong>
        {sample.artist ? <p>{sample.artist}</p> : null}
      </div>
      <svg viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd" aria-hidden="true">
        <path d={PROVIDER_GLYPHS[provider]} />
      </svg>
      <span className="pc-stall-player-play" aria-hidden="true">
        <StallPlayIcon />
      </span>
    </div>
  );
}
