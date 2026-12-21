"use client";

import React, { useState } from "react";
import type { StallItemData } from "@/lib/stalls/item";
import { normalizeStallCurrency } from "@/lib/stalls/currencies";
import { formatStallMoney, poundsToPence } from "@/lib/stalls/pricing";
import { computeCartPostageMinor } from "@/lib/stalls/shipping";
import { DEMO_STALL_NOTE, useStall } from "@/components/themes/stall-kit/StallContext";
import { StallContactSheet, type ContactMode } from "@/components/themes/stall-kit/StallContactSheet";
import { StallPhoto } from "@/components/themes/stall-kit/StallParts";
import { StallReportSheet } from "@/components/themes/stall-kit/StallReportSheet";
import { StallVariantPicker, useStallVariant } from "@/components/themes/stall-kit/StallVariantPicker";
import { FoilFooter, FoilHeader, type FoilHeaderText } from "./FoilHeader";
import { FoilAvatar, FoilIcon, FoilPrice, useShareLink } from "./FoilParts";

export interface FoilMoreItem {
  id: string;
  title: string;
  meta: string;
  image: string;
  href: string;
  price: number;
  postage: number;
  was?: number | null;
  sold?: boolean;
  digital?: boolean;
}

export interface FoilItemText {
  eyebrow: string;
  detailsHeading: string;
  thumbCaption: string;
  addLabel: string;
  messageLabel: string;
  reportItemLabel: string;
  moreHeading: string;
  postageHeading: string;
  offerLabel: string;
}

/** The seller's postage services as radio cards. In the cart, free-over-amount rules apply. */
export function FoilPostage({ name, heading, selectedId, onSelect, subtotalMinor }: { name: string; heading: string; selectedId: string; onSelect: (id: string) => void; subtotalMinor?: number }) {
  const { stall, postage } = useStall();
  const currency = normalizeStallCurrency(stall?.currency);
  return (
    <fieldset className="fp-postage">
      <legend className="fp-kicker">{heading || <span className="fp-sr">Postage</span>}</legend>
      {(postage?.services ?? []).map((s) => {
        const cost = subtotalMinor === undefined ? s.priceMinor : computeCartPostageMinor(s, subtotalMinor, postage?.freeOverMinor ?? null);
        return (
          <label key={s.id} className={s.id === selectedId ? "is-selected" : undefined}>
            <input type="radio" name={name} checked={s.id === selectedId} onChange={() => onSelect(s.id)} />
            <span>
              {s.speed}
              {s.tracked ? " · Tracked" : ""}
              <small>{[s.carrierName, s.serviceName].filter(Boolean).join(" ")}</small>
            </span>
            <b>{cost === 0 ? "Free" : formatStallMoney(cost, currency)}</b>
          </label>
        );
      })}
    </fieldset>
  );
}

export function FoilItemPage({
  item,
  moreItems,
  header,
  text,
}: {
  item: StallItemData;
  moreItems: FoilMoreItem[];
  header: FoilHeaderText;
  text: FoilItemText;
}) {
  const { name, location, avatar, homeHref, stall, cart, postage, isDemo } = useStall();
  const hasVariants = Boolean(item.variants?.length && item.options?.length);
  const [photo, setPhoto] = useState(0);
  const choice = useStallVariant(item, { onPhoto: (idx) => setPhoto(idx) });
  const photos = (hasVariants ? choice.view.photos : item.photos).filter(Boolean);
  // "One size" is not a choice.
  const sizes = item.sizes.filter((v) => !(item.sizes.length === 1 && /^one[ -]?size$/i.test(v.trim())));
  const colours = item.colours;
  const [size, setSize] = useState(sizes.length === 1 ? sizes[0] : "");
  const [colour, setColour] = useState(colours[0] ?? "");
  const [contact, setContact] = useState<ContactMode | null>(null);
  const [reporting, setReporting] = useState(false);
  const { notice, setNotice, share } = useShareLink();

  const services = item.digital ? [] : postage?.services ?? [];
  const service = services.find((s) => s.id === postage?.selectedId) ?? services[0] ?? null;
  const sold = hasVariants ? choice.view.sold : item.stock <= 0;
  const effectivePricePounds = hasVariants ? choice.view.pricePounds : item.pricePounds;
  const effectiveWasPounds = hasVariants ? choice.view.wasPounds : item.wasPounds;
  // Same free-over-amount rule as the cart.
  const itemMinor = poundsToPence(effectivePricePounds);
  const postagePounds = service ? computeCartPostageMinor(service, itemMinor, postage?.freeOverMinor ?? null) / 100 : item.postagePounds;
  const inCart = item.oneOfOne && cart.items.some((i) => i.id.split("|")[0] === item.id);
  const at = Math.min(photo, Math.max(0, photos.length - 1));
  const choices = [
    { label: "Colour", values: colours, value: colour, pick: setColour },
    { label: "Size", values: sizes, value: size, pick: setSize },
  ].filter((c) => c.values.length > 0);
  const chosen = [colour, size].filter(Boolean);
  const subtitle = [item.size, item.condition].filter(Boolean).join(" · ");

  const add = () => {
    if (inCart) return cart.setOpen(true);
    if (hasVariants) {
      if (choice.prompt) return setNotice(choice.prompt);
      setNotice("");
      cart.add(choice.cartLine());
      cart.setOpen(true);
      return;
    }
    if (sizes.length > 1 && !size) return setNotice("Pick a size first.");
    setNotice("");
    cart.add({
      id: chosen.length ? `${item.id}|${chosen.join("|")}` : item.id,
      name: item.title,
      pricePounds: item.pricePounds,
      postagePounds: item.postagePounds,
      image: photos[0] ?? "",
      meta: chosen.join(" · ") || item.size,
      quantity: 1,
      oneOfOne: item.oneOfOne,
      stock: item.stock,
      digital: item.digital,
    });
    cart.setOpen(true);
  };

  return (
    <div className="fp-page">
      <FoilHeader text={header} page="item" />
      <main className="fp-main fp-item">
        <nav className="fp-crumbs" aria-label="Breadcrumb">
          <a href={homeHref}>{name}</a>
          <span aria-hidden="true">/</span>
          <a href={`${homeHref}#fp-items`}>{header.items}</a>
          {item.category ? (
            <>
              <span aria-hidden="true">/</span>
              <span>{item.category}</span>
            </>
          ) : null}
        </nav>

        <div className="fp-item-grid">
          <div className="fp-gallery">
            <div className="fp-stage">
              <StallPhoto src={photos[at] ?? ""} alt={item.title} />
              {photos.length > 1 ? (
                <>
                  <span className="fp-count">
                    {at + 1} / {photos.length}
                  </span>
                  <button type="button" className="fp-round fp-next" aria-label="Next photo" onClick={() => setPhoto((at + 1) % photos.length)}>
                    <FoilIcon name="arrow" />
                  </button>
                </>
              ) : null}
            </div>
            {photos.length > 1 ? (
              <div className="fp-thumbs">
                {/* The first photo is already on the stage; the rest get a captioned thumbnail. */}
                {photos.slice(1).map((src, i) => (
                  <button key={`${src}-${i}`} type="button" aria-pressed={at === i + 1} onClick={() => setPhoto(at === i + 1 ? 0 : i + 1)}>
                    <StallPhoto src={src} alt={`${item.title}, photo ${i + 2}`} />
                    <span>{i === 0 && text.thumbCaption ? text.thumbCaption : `Photo ${i + 2}`}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="fp-buy">
            {text.eyebrow || item.category ? <p className="fp-kicker">{text.eyebrow || item.category}</p> : null}
            <h1>{item.title}</h1>
            {subtitle ? <p className="fp-subtitle">{subtitle}</p> : null}
            <FoilPrice large price={effectivePricePounds} postage={postagePounds} was={effectiveWasPounds} digital={item.digital} />

            {item.description || hasVariants || choices.length || item.facts.length ? (
              <section className="fp-details">
                <h2>{text.detailsHeading || <span className="fp-sr">Item details</span>}</h2>
                <div className="fp-details-row">
                  {hasVariants ? (
                    <StallVariantPicker
                      options={choice.view.options}
                      onPick={(opt, val) => {
                        setNotice("");
                        choice.pick(opt, val);
                      }}
                    />
                  ) : (
                    choices.map((c) => (
                      <div key={c.label} className="fp-chips" role="group" aria-label={c.label}>
                        {c.values.map((v) => (
                          <button
                            key={v}
                            type="button"
                            className="fp-pill"
                            aria-pressed={v === c.value}
                            onClick={() => {
                              setNotice("");
                              c.pick(v);
                            }}
                          >
                            {v}
                          </button>
                        ))}
                      </div>
                    ))
                  )}
                </div>
                {item.description ? <p className="fp-details-desc">{item.description}</p> : null}
                {item.facts.length ? (
                  <dl className="fp-facts">
                    {item.facts.map((f) => (
                      <div key={f.label}>
                        <dt>{f.label}</dt>
                        <dd>{f.value}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
              </section>
            ) : null}

            {services.length ? <FoilPostage name="fp-item-postage" heading={text.postageHeading} selectedId={service?.id ?? ""} onSelect={(id) => postage?.select(id)} subtotalMinor={itemMinor} /> : null}

            <button type="button" className="fp-btn fp-btn-main fp-btn-wide" onClick={add} disabled={sold} aria-label={!sold && !inCart && !text.addLabel ? "Add to cart" : undefined}>
              <FoilIcon name="bag" />
              <span>{sold ? (hasVariants ? choice.view.stockLabel : "Sold") : inCart ? "View cart" : text.addLabel}</span>
            </button>
            {stall && item.acceptOffers && !sold ? (
              <button type="button" className="fp-btn fp-btn-wide" onClick={() => (isDemo ? setNotice(DEMO_STALL_NOTE) : setContact("offer"))}>
                <FoilIcon name="chat" />
                <span>{text.offerLabel || "Make an offer"}</span>
              </button>
            ) : null}
            <div className="fp-actions">
              <button type="button" className="fp-btn fp-btn-wide" onClick={() => (isDemo ? setNotice(DEMO_STALL_NOTE) : setContact("message"))} aria-label={text.messageLabel ? undefined : "Message seller"}>
                <FoilIcon name="chat" />
                <span>{text.messageLabel}</span>
              </button>
              <button type="button" className="fp-round" aria-label="Share this item" onClick={() => share(item.title, window.location.href)}>
                <FoilIcon name="share" />
              </button>
            </div>
            {notice ? (
              <p className="fp-notice" role="status">
                {notice}
              </p>
            ) : null}

            <div className="fp-seller-line">
              <FoilAvatar src={avatar} name={name} />
              <p>
                <strong>{name}</strong>
                <span>{[location, stall?.trader ? "Business seller" : "Private seller"].filter(Boolean).join(" · ")}</span>
              </p>
            </div>
            {stall?.trader && stall.contact ? (
              <p className="fp-trader">
                {[stall.contact.businessName, stall.contact.address, stall.contact.email, stall.contact.phone].filter(Boolean).join(" · ")}
              </p>
            ) : null}
            <button type="button" className="fp-btn fp-report-item" onClick={() => setReporting(true)}>
              {text.reportItemLabel || "Report item"}
            </button>
          </div>
        </div>

        {moreItems.length ? (
          <section className="fp-more">
            {text.moreHeading ? <h2>{text.moreHeading}</h2> : null}
            <div className="fp-more-list">
              {moreItems.map((m) => (
                <a key={m.id} href={m.href} className="fp-more-card">
                  <StallPhoto src={m.image} alt={m.title} />
                  <div>
                    <h3>{m.title}</h3>
                    {m.meta ? <p>{m.meta}</p> : null}
                    {m.sold ? <span className="fp-tag is-sold fp-more-sold">Sold</span> : null}
                    <FoilPrice price={m.price} postage={m.postage} was={m.was} digital={m.digital} />
                  </div>
                </a>
              ))}
            </div>
          </section>
        ) : null}
      </main>
      <FoilFooter />

      <StallContactSheet
        mode={contact}
        onClose={() => setContact(null)}
        item={hasVariants ? { ...choice.contactItem, postagePounds } : { ...item, postagePounds }}
        onResume={hasVariants ? choice.selectVariant : undefined}
      />
      <StallReportSheet open={reporting} onClose={() => setReporting(false)} productId={item.id} title={text.reportItemLabel || "Report item"} />
    </div>
  );
}
