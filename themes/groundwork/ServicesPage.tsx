"use client";

import React, { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { ContactBox, Mark, TwoTone } from "./parts";
import { usePortfolio } from "./usePortfolio";

export default function ServicesPage() {
  const { content } = usePortfolio();
  const { services_page: intro, services, process: steps, faq } = content;
  const serviceItems: any[] = services.items ?? [];
  const stepItems: any[] = steps.items ?? [];
  const questions: any[] = faq.items ?? [];
  const [open, setOpen] = useState<number[]>([0]);
  const toggle = (i: number) => setOpen((now) => (now.includes(i) ? now.filter((n) => n !== i) : [...now, i]));

  return (
    <>
      <Mark id="services_page">
        <section className="intro">
          <p className="label">{intro.eyebrow}</p>
          <h1 className="h1">
            <TwoTone first={intro.title} second={intro.titleAccent} />
          </h1>
          {intro.intro ? <p className="intro-text">{intro.intro}</p> : null}
        </section>
      </Mark>
      <Mark id="services">
        <section className="svc-rows">
          {serviceItems.map((service, i) => (
            <article key={i} className="svc-row">
              <h3>{service.title}</h3>
              <div>
                <p>{service.detail || service.text}</p>
                {service.tags ? <p className="svc-tags">{service.tags}</p> : null}
              </div>
            </article>
          ))}
        </section>
      </Mark>
      {steps.enabled !== false && stepItems.length > 0 ? (
        <Mark id="process">
          <section className="band band-process">
            <div className="band-in">
              <p className="label label-lime">{steps.eyebrow}</p>
              <h2 className="h2">{steps.title}</h2>
              <div className="steps">
                {stepItems.map((step, i) => (
                  <div key={i} className="step">
                    <div className="step-head">
                      <span className="step-n">{String(i + 1).padStart(2, "0")}</span>
                      <h3>{step.title}</h3>
                    </div>
                    <p>{step.text}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </Mark>
      ) : null}
      {faq.enabled !== false && questions.length > 0 ? (
        <Mark id="faq">
          <section className="faqs">
            <p className="label">{faq.eyebrow}</p>
            <h2 className="h2">{faq.title}</h2>
            <div className="faq-list">
              {questions.map((item, i) => {
                const isOpen = open.includes(i);
                return (
                  <div key={i} className={`faq ${isOpen ? "open" : ""}`}>
                    <button className="faq-q" type="button" aria-expanded={isOpen} onClick={() => toggle(i)}>
                      <span>{item.question}</span>
                      <span className="faq-ic">
                        {isOpen ? <Minus className="ic ic-sm" aria-hidden /> : <Plus className="ic ic-sm" aria-hidden />}
                      </span>
                    </button>
                    <div className="faq-a">
                      <p>{item.answer}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </Mark>
      ) : null}
      <ContactBox />
    </>
  );
}
