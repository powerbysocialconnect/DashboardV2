"use client";

import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import { SectionMark, type LocalServiceSectionProps } from "./LocalServiceShared";

interface FaqItem {
  question?: string;
  answer?: string;
}

export function LocalServiceFaq({
  data,
  isPreview,
  sectionId = "faq",
  label,
  surface = false,
  className = "",
}: LocalServiceSectionProps) {
  if (data.enabled === false) return null;
  const items: FaqItem[] = Array.isArray(data.items) ? data.items : [];
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <SectionMark sectionId={sectionId} label={label} isPreview={isPreview}>
      <section className={`pc-ls-section ${surface ? "pc-ls-section--surface" : ""} ${className}`.trim()}>
        <div className="pc-ls-inner">
          <div className="pc-ls-head">
            {data.eyebrow ? <p className="pc-ls-eyebrow">{data.eyebrow}</p> : null}
            {data.heading ? <h2 className="pc-ls-heading">{data.heading}</h2> : null}
            {data.intro ? <p className="pc-ls-intro">{data.intro}</p> : null}
          </div>

          <div className="pc-ls-faq-list">
            {items.map((item, i) => {
              const isOpen = openIndex === i;
              return (
                <div key={i} className="pc-ls-faq-item">
                  <button
                    type="button"
                    className="pc-ls-faq-trigger"
                    aria-expanded={isOpen}
                    onClick={() => setOpenIndex(isOpen ? null : i)}
                  >
                    <span>{item.question}</span>
                    <ChevronDown
                      size={18}
                      style={{
                        flexShrink: 0,
                        transform: isOpen ? "rotate(180deg)" : "none",
                        transition: "transform 0.15s ease",
                      }}
                      aria-hidden
                    />
                  </button>
                  {isOpen && item.answer ? <p className="pc-ls-faq-answer">{item.answer}</p> : null}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </SectionMark>
  );
}
