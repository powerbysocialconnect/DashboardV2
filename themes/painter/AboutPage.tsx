"use client";

import React from "react";
import CtaBand from "./CtaBand";
import { Mark } from "./parts";
import { usePainter } from "./usePainter";

export default function AboutPage() {
  const { content, store } = usePainter();
  const about = content.about_page ?? {};
  const title = String(about.title || store?.name || "").trim();

  return (
    <>
      <Mark id="about_page">
        <section className="ao-section ao-work-head">
          <div className="ao-wrap">
            {about.eyebrow ? <p className="ao-mono">{String(about.eyebrow)}</p> : null}
            {title ? <h1 className="ao-display ao-h1">{title}</h1> : null}
            {about.intro ? <p className="ao-work-intro">{String(about.intro)}</p> : null}
          </div>
        </section>
      </Mark>
      <CtaBand />
    </>
  );
}
