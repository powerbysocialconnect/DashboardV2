"use client";

import React, { useState } from "react";
import { Minus, Plus } from "lucide-react";
import CtaBand from "./CtaBand";
import { Mark } from "./parts";
import { usePainter } from "./usePainter";

type AnyItem = Record<string, unknown>;
const asList = (v: unknown): AnyItem[] => (Array.isArray(v) ? (v as AnyItem[]) : []);

function serviceAnchorId(item: AnyItem, index: number): string {
  const url = String(item.linkUrl ?? "");
  const hashIdx = url.indexOf("#");
  if (hashIdx >= 0 && hashIdx < url.length - 1) return url.slice(hashIdx + 1);
  return `service-${index + 1}`;
}

export default function ServicesPage() {
  const { content } = usePainter();
  const intro = content.services_page ?? {};
  const services = content.services ?? {};
  const steps = content.process ?? {};
  const faq = content.faq ?? {};
  const serviceItems = asList(services.items);
  const stepItems = asList(steps.items);
  const questions = asList(faq.items);
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <>
      <Mark id="services_page">
        <section className="ao-section ao-work-head">
          <div className="ao-wrap">
            {intro.eyebrow ? <p className="ao-mono">{String(intro.eyebrow)}</p> : null}
            {intro.title ? <h1 className="ao-display ao-h1">{String(intro.title)}</h1> : null}
            {intro.intro ? <p className="ao-work-intro">{String(intro.intro)}</p> : null}
          </div>
        </section>
      </Mark>

      {services.enabled !== false && serviceItems.length > 0 ? (
        <Mark id="services">
          <section className="ao-section ao-section--tight-top">
            <div className="ao-wrap ao-grid-3">
              {serviceItems.map((service, i) => {
                const title = String(service.title ?? "");
                return (
                  <article key={`${title}-${i}`} id={serviceAnchorId(service, i)} className="ao-photo-card">
                    <div className="ao-card-media">
                      {service.photo ? (
                        <img src={String(service.photo)} alt={String(service.photoAlt || title)} />
                      ) : null}
                    </div>
                    <h2 className="ao-display ao-card-title">{title}</h2>
                    <p className="ao-card-desc">{String(service.description ?? "")}</p>
                  </article>
                );
              })}
            </div>
          </section>
        </Mark>
      ) : null}

      {steps.enabled !== false && stepItems.length > 0 ? (
        <Mark id="process">
          <section className="ao-section">
            <div className="ao-wrap">
              {steps.title ? <h2 className="ao-display ao-h2">{String(steps.title)}</h2> : null}
              <div className="ao-grid-3">
                {stepItems.map((step, i) => (
                  <div key={`${String(step.title ?? "")}-${i}`} className="ao-soft-card">
                    {step.stepLabel ? <p className="ao-mono ao-step-label">{String(step.stepLabel)}</p> : null}
                    <h3 className="ao-display ao-card-title">{String(step.title ?? "")}</h3>
                    {step.description ? <p className="ao-card-desc">{String(step.description)}</p> : null}
                  </div>
                ))}
              </div>
            </div>
          </section>
        </Mark>
      ) : null}

      {faq.enabled !== false && questions.length > 0 ? (
        <Mark id="faq">
          <section className="ao-section">
            <div className="ao-wrap">
              {faq.title ? <h2 className="ao-display ao-h2">{String(faq.title)}</h2> : null}
              <div className="ao-faq-list">
                {questions.map((item, idx) => {
                  const isOpen = openIndex === idx;
                  return (
                    <div key={`${String(item.question ?? "")}-${idx}`} className="ao-faq-item">
                      <button
                        type="button"
                        className="ao-faq-trigger"
                        aria-expanded={isOpen}
                        onClick={() => setOpenIndex(isOpen ? null : idx)}
                      >
                        <span>{String(item.question ?? "")}</span>
                        {isOpen ? <Minus size={18} aria-hidden /> : <Plus size={18} aria-hidden />}
                      </button>
                      {isOpen && item.answer ? <p className="ao-faq-answer">{String(item.answer)}</p> : null}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </Mark>
      ) : null}

      <CtaBand />
    </>
  );
}
