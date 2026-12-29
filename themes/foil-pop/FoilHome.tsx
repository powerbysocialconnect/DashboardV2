"use client";

import React, { useState } from "react";
import { isSamplePinned, type StallItemData } from "@/lib/stalls/item";
import { stallCardPostageMajor } from "@/lib/stalls/shipping";
import {
  assignSampleSubcategories,
  buildStallThemeCategoryTree,
  resolveStallEmptyFilter,
  stallItemMatchesCategoryFilter,
} from "@/lib/stalls/categories";
import { DEMO_STALL_NOTE, useStall } from "@/components/themes/stall-kit/StallContext";
import { StallSubcategoryStrip } from "@/components/themes/stall-kit/StallSubcategoryStrip";
import { StallContactSheet, type ContactMode } from "@/components/themes/stall-kit/StallContactSheet";
import { StallEmbed } from "@/components/themes/stall-kit/StallEmbed";
import { StallPhoto } from "@/components/themes/stall-kit/StallParts";
import { StallQRCode, downloadStallQR } from "@/components/themes/stall-kit/StallQRCode";
import { StallReportSheet } from "@/components/themes/stall-kit/StallReportSheet";
import { SAMPLE_SOCIAL_SVGS } from "@/components/themes/stall-kit/sampleSocials";
import type { SectionRecord } from "@/components/themes/stall-kit/StallHome";
import type { StallThemePresetOptions } from "@/components/themes/stall-kit/StallThemeDefinition";
import { EditorSectionMarker } from "@/components/themes/shared/EditorSectionMarker";
import { NewsletterSection } from "@/components/themes/sections/newsletter";
import { FoilFooter, FoilHeader, type FoilHeaderText } from "./FoilHeader";
import { FoilAvatar, FoilIcon, FoilPrice, useShareLink, worded } from "./FoilParts";
import { siteWords } from "@/lib/stalls/siteWords";

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
/** An owner may clear a picture to hide it; only a missing value falls back to the demo. */
const image = (value: unknown, fallback: string) => (typeof value === "string" ? value : fallback);

interface Card {
  key: string;
  title: string;
  category: string;
  categoryId?: string | null;
  meta: string;
  price: number;
  postage: number;
  was?: number | null;
  digital?: boolean;
  image: string;
  sold: boolean;
  href: string | null;
  sample: boolean;
}

export interface FoilHomeProps {
  preset: StallThemePresetOptions;
  items: StallItemData[];
  sections: SectionRecord[];
  sec: (id: string) => SectionRecord;
  pick: (value: unknown, example: string, fromStall?: string) => string;
  header: FoilHeaderText;
  /** The stall's address without the scheme. */
  link: string;
  itemHref: (item: StallItemData) => string;
  /** Where sample items lead; null on a real stall. */
  sampleHref: string | null;
  initialCategory: string;
}

const BODY = ["profile", "pinned_item", "media_embed", "catalog", "reviews", "promo_banner", "section_photos", "promo_banner_2", "newsletter", "share_stall"];

export function FoilHome({ preset, items, sections, sec, pick, header, link, itemHref, sampleHref, initialCategory }: FoilHomeProps) {
  const { stall, name, location, avatar, isPreview, isSample, isLiveEmpty = false, isDemo, reportLabel, sectionStyle, categories: ctxCategories, postage } = useStall();
  const say = siteWords(Boolean(stall?.storeCheckout));
  const { sample } = preset;
  const [category, setCategory] = useState(initialCategory);
  const [expandedMainId, setExpandedMainId] = useState<string | null>(null);
  const [contact, setContact] = useState<ContactMode | null>(null);
  const [reporting, setReporting] = useState(false);
  const [sampleNotice, setSampleNotice] = useState(false);
  const { notice, setNotice, copy, share } = useShareLink();
  const [noticeAt, setNoticeAt] = useState("");
  const subcatWrapRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!expandedMainId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpandedMainId(null);
    };
    const onClick = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (target && subcatWrapRef.current && !subcatWrapRef.current.contains(target)) {
        setExpandedMainId(null);
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [expandedMainId]);
  const address = `https://${link}`;
  const real = Boolean(stall);

  const profile = sec("profile");
  const catalog = sec("catalog");
  const pinned = sec("pinned_item");
  const shareSec = sec("share_stall");
  const embed = sec("media_embed");

  // ── Items ────────────────────────────────────────────────────────────────
  const meta = (i: StallItemData) => [i.size, i.condition].filter(Boolean).join(" · ");
  const card = (i: StallItemData): Card => ({
    key: i.id,
    title: i.title,
    category: i.category,
    categoryId: i.categoryId ?? null,
    meta: meta(i),
    price: i.pricePounds,
    postage: stallCardPostageMajor(i, postage ?? stall?.shipping),
    was: i.wasPounds,
    digital: i.digital,
    image: i.photos[0] ?? "",
    sold: i.stock <= 0,
    href: itemHref(i),
    sample: false,
  });
  const pinnedOn = pinned.enabled !== false;
  const realPinned = pinnedOn ? items.filter((i) => i.pinned).slice(0, Math.max(1, stall?.maxPinned ?? 1)) : [];
  const sampleRows = (Array.isArray(catalog.items) ? catalog.items : sample.items) as unknown as Array<Record<string, unknown>>;
  // On a real stall with no items yet, a sample is only its photo: no made-up name, price or details.
  const cards: Card[] = isSample
    ? sampleRows.map((row, i) => ({
        key: `${str(row.id) || "sample"}-${i}`,
        title: real ? "Your item" : str(row.title) || "Sample item",
        category: real ? "" : str(row.category),
        meta: real ? "" : [str(row.size), str(row.condition)].filter(Boolean).join(" · "),
        price: Number(row.price) || 0,
        postage: Number(row.postage ?? sample.pinnedPostage),
        image: str(row.image),
        sold: !real && row.sold === true,
        href: sampleHref,
        sample: real,
      }))
    : items.filter((i) => !realPinned.includes(i)).map(card);

  const categoryTree = React.useMemo(
    () =>
      ctxCategories && ctxCategories.length > 0
        ? ctxCategories
        : buildStallThemeCategoryTree({ flatNames: header.categories, themeCode: preset.code, isSample }),
    [ctxCategories, header.categories, preset.code, isSample]
  );
  const displayCards = React.useMemo(
    () => (isSample && !isLiveEmpty ? assignSampleSubcategories(cards, categoryTree) : cards),
    [isSample, isLiveEmpty, cards, categoryTree]
  );
  const active = category;
  const shown = active
    ? displayCards.filter((c) => stallItemMatchesCategoryFilter(c, active, categoryTree))
    : displayCards;
  const expandedNode = expandedMainId
    ? categoryTree.find((n) => n.id === expandedMainId && n.children.length > 0) ?? null
    : null;
  const valFor = (id: string, nodeName: string) =>
    id.startsWith("sample-") || id.startsWith("flat-") ? nodeName : id;
  const isNodeSelected = (id: string, nodeName: string) =>
    Boolean(active) && (active.toLowerCase() === id.toLowerCase() || active.toLowerCase() === nodeName.toLowerCase());

  const demoPinned: Card = {
    key: "pinned",
    title: real ? "Your item" : worded(pinned.title, sample.pinnedTitle, "", false) || sample.pinnedTitle,
    category: "",
    meta: real ? "" : worded(pinned.meta, sample.pinnedMeta, "", false),
    price: Number(pinned.price ?? sample.pinnedPrice),
    postage: Number(pinned.postage ?? sample.pinnedPostage),
    image: image(pinned.image, sample.pinnedImage),
    sold: false,
    href: sampleHref,
    sample: real,
  };
  const pinnedCards = !pinnedOn ? [] : isSample ? [demoPinned] : realPinned.map((i) => (isSamplePinned(i, sample) ? { ...card(i), meta: sample.pinnedMeta, image: sample.pinnedImage } : card(i)));

  const DEFAULT_DETAIL = "/themes/foil-pop/pinned/foil-detail.webp";
  const ownDetail = image(pinned.secondaryImage, DEFAULT_DETAIL);
  const detailFor = (index: number) => {
    if (isSample || isSamplePinned(realPinned[index], sample)) return ownDetail;
    if (index === 0 && ownDetail && ownDetail !== DEFAULT_DETAIL) return ownDetail;
    return realPinned[index]?.photos[1] ?? "";
  };
  const caption = worded(pinned.detailCaption, "Foil finish · detail", "Photo 2", real);

  const sampleClick = () => {
    // Buyers on a live stall with no items never see the owner's "add your first item" note.
    if (stall && isSample && !isLiveEmpty) setSampleNotice(true);
  };
  const sampleTap = sampleNotice ? (
    <p className="fp-notice" role="status">
      This is a sample item. Add your first item to replace it.
    </p>
  ) : null;

  // ── Hero and seller ──────────────────────────────────────────────────────
  const title = worded(profile.heroTitle, sample.heroTitle, "The collection", real);
  const lines = title.split(/\r?\n/).filter(Boolean);
  const eyebrow = worded(profile.heroEyebrow, "Y2K accessories", "", real);
  const subtitle = worded(profile.heroSubtitle, sample.heroSubtitle, "", real);
  const heroButton = worded(profile.heroButtonLabel, "Browse items", "Browse all items", real);
  const banner = image(profile.bannerImage, sample.bannerImage);
  const ownBio = str(profile.bio);
  const bio = real ? (ownBio && ownBio !== sample.bio ? ownBio : stall?.bio || ownBio) : worded(profile.bio, sample.bio, "", false);
  const closed = stall?.open === false || profile.isOpen === false;
  const socials = stall
    ? stall.socials?.items ?? []
    : ((Array.isArray(profile.socials) ? profile.socials : sample.socials) as Array<Record<string, unknown>>).map((s) => ({
        slug: str(s.slug),
        name: str(s.label) || str(s.slug),
        url: "",
        svg: (SAMPLE_SOCIAL_SVGS as Record<string, string>)[str(s.slug)] ?? "",
      }));

  // ── Share ────────────────────────────────────────────────────────────────
  const demoQr = stall ? undefined : str(shareSec.qrImage) || sample.qrImage;
  const shareHeading = worded(shareSec.heading, "Share {name}", "Share {name}", real).replace("{name}", name);
  const shareCaption = say("Scan to open the stall.", worded(shareSec.caption, "Scan to open the stall.", "Scan to open the stall.", real));
  const downloadLabel = worded(shareSec.downloadLabel, "Download QR", "Download QR", real);
  const copyLabel = worded(shareSec.copyLabel, "Copy link", "Copy link", real);
  const kicker = worded(pinned.kicker, "Pinned item", "Pinned item", real);
  const viewLabel = worded(pinned.buttonLabel, "View item", "View item", real);
  const messageLabel = worded(profile.messageButtonLabel, "Message", "Message", real);
  const shareLabel = worded(profile.shareButtonLabel, "Share", "Share", real);
  const itemsHeading = worded(catalog.heading, sample.catalogHeading, "Items", real);

  const shell = (id: string, className: string) => ({
    className,
    "data-pc-section": id,
    "data-editor-section": isPreview ? id : undefined,
    "data-own-bg": sectionStyle(id) ? "" : undefined,
    style: sectionStyle(id),
  });

  const render: Record<string, () => React.ReactNode> = {
    profile: () => (
      <div key="profile">
        <section {...shell("profile", "fp-hero")}>
          {banner ? (
            <div className="fp-hero-photo">
              <img src={banner} alt="" style={{ objectPosition: str(profile.bannerFocus) || "center" }} />
            </div>
          ) : null}
          <div className="fp-hero-copy">
            {eyebrow ? <p className="fp-kicker">{eyebrow}</p> : null}
            <h1>
              {lines.map((line, i) => (
                <span key={i} className={lines.length > 1 && i === lines.length - 1 ? "is-second" : undefined}>
                  {line}
                </span>
              ))}
            </h1>
            {subtitle ? <p className="fp-hero-sub">{subtitle}</p> : null}
            {heroButton ? (
              <a className="fp-btn fp-hero-btn" href={str(profile.heroButtonUrl) || "#fp-items"}>
                <FoilIcon name="arrow" />
                <span>{heroButton}</span>
              </a>
            ) : null}
          </div>
        </section>

        <section className="fp-seller" data-pc-section="profile" data-editor-section={isPreview ? "profile" : undefined}>
          <div className="fp-seller-who">
            <FoilAvatar src={avatar} name={name} />
            <div>
              <h2>{name}</h2>
              <p>{[location, stall?.trader ? "Business seller" : "Private seller"].filter(Boolean).join(" · ")}</p>
            </div>
          </div>
          {bio ? <p className="fp-seller-bio">{bio}</p> : null}
          <div className="fp-seller-actions">
            {socials.map((s) => {
              const icon = <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: s.svg }} />;
              return s.url ? (
                <a key={s.slug} className="fp-round" href={s.url} target="_blank" rel="noopener noreferrer" aria-label={s.name}>
                  {icon}
                </a>
              ) : (
                <span key={s.slug} className="fp-round" role="img" aria-label={s.name}>
                  {icon}
                </span>
              );
            })}
            <button
              type="button"
              className="fp-btn"
              onClick={() => {
                if (isDemo) {
                  setNoticeAt("seller");
                  setNotice(DEMO_STALL_NOTE);
                } else {
                  setContact("message");
                }
              }}
              aria-label={messageLabel ? undefined : "Message seller"}
            >
              <FoilIcon name="chat" />
              <span>{messageLabel}</span>
            </button>
            <button
              type="button"
              className="fp-btn"
              aria-label={shareLabel ? undefined : "Share"}
              onClick={() => {
                setNoticeAt("seller");
                void share(name, address);
              }}
            >
              <FoilIcon name="share" />
              <span>{shareLabel}</span>
            </button>
          </div>
          {closed ? <p className="fp-closed">{say("This stall is closed for now. You can still look around.")}</p> : null}
          {notice && noticeAt === "seller" ? (
            <p className="fp-notice" role="status">
              {notice}
            </p>
          ) : null}
          {stall?.trader && stall.contact ? (
            <p className="fp-trader">
              {[stall.contact.businessName, stall.contact.address, stall.contact.email, stall.contact.phone].filter(Boolean).join(" · ")}
            </p>
          ) : null}
        </section>
      </div>
    ),

    pinned_item: () =>
      pinnedCards.length ? (
        <div key="pinned_item" {...shell("pinned_item", "fp-pinned-list")}>
          {pinnedCards.map((c, i) => {
            const detail = detailFor(i);
            return (
              <article key={c.key} className={`fp-pinned${detail ? "" : " has-no-detail"}`}>
                <div className="fp-pinned-photo">
                  <StallPhoto src={c.image} alt={c.title} />
                </div>
                <div className="fp-pinned-copy">
                  {kicker ? <p className="fp-kicker">{kicker}</p> : null}
                  <h2>{c.title}</h2>
                  {c.meta ? <p className="fp-pinned-meta">{c.meta}</p> : null}
                  {c.sample && real ? null : <FoilPrice large price={c.price} postage={c.postage} was={c.was} digital={c.digital} />}
                  {c.href ? (
                    <a className="fp-btn fp-btn-main" href={c.href} onClick={sampleClick}>
                      <FoilIcon name="arrow" />
                      <span>{viewLabel || "View item"}</span>
                    </a>
                  ) : null}
                </div>
                {detail ? (
                  <figure className="fp-pinned-detail">
                    <StallPhoto src={detail} alt="" />
                    {caption ? <figcaption>{caption}</figcaption> : null}
                  </figure>
                ) : null}
              </article>
            );
          })}
        </div>
      ) : null,

    media_embed: () => {
      const url = str(embed.embedUrl);
      const title = str(embed.previewTitle);
      if (embed.enabled === false || !(url || (isSample && title))) return null;
      return (
        <section key="media_embed" {...shell("media_embed", "fp-embed")}>
          <StallEmbed
            embedUrl={url}
            accent=""
            sample={isSample ? { cover: str(embed.previewCover), label: str(embed.previewProviderLabel), title, artist: str(embed.previewArtist) } : null}
          />
        </section>
      );
    },

    catalog: () => (
      <section key="catalog" id="fp-items" {...shell("catalog", "fp-items")}>
        <div className="fp-items-head">
          {itemsHeading ? <h2>{itemsHeading}</h2> : null}
          {catalog.showCategoryTabs !== false && categoryTree.length ? (
            <div ref={subcatWrapRef} style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%" }}>
              <div className="fp-chips" role="group" aria-label="Categories">
                <button
                  type="button"
                  className="fp-pill"
                  aria-pressed={!active}
                  onClick={() => {
                    setCategory("");
                    setExpandedMainId(null);
                  }}
                >
                  {header.allItems}
                </button>
                {categoryTree.map((node) => {
                  const hasKids = node.children.length > 0;
                  const nodeActive = isNodeSelected(node.id, node.name) || node.children.some((s) => isNodeSelected(s.id, s.name));
                  const isOpen = hasKids && expandedMainId === node.id;
                  return (
                    <button
                      key={node.id}
                      type="button"
                      className="fp-pill"
                      aria-pressed={nodeActive}
                      aria-expanded={hasKids ? isOpen : undefined}
                      onClick={() => {
                        setCategory(valFor(node.id, node.name));
                        setExpandedMainId(hasKids ? (isOpen ? null : node.id) : null);
                      }}
                    >
                      {node.name}
                    </button>
                  );
                })}
              </div>
              <StallSubcategoryStrip node={expandedNode} activeFilter={active} onSelect={setCategory} />
            </div>
          ) : null}
        </div>
        {sampleTap}
        <div className="fp-grid">
          {shown.map((c) => {
            const inner = (
              <>
                <div className="fp-card-photo">
                  <StallPhoto src={c.image} alt={c.title} />
                  {c.sold ? <span className="fp-tag is-sold">Sold</span> : null}
                </div>
                <h3>{c.title}</h3>
                {c.meta ? <p>{c.meta}</p> : null}
                {c.sample ? null : <FoilPrice price={c.price} postage={c.postage} was={c.was} digital={c.digital} />}
              </>
            );
            if (c.href) {
              return (
                <a key={c.key} href={c.href} className="fp-card">
                  {inner}
                </a>
              );
            }
            // A live stall's placeholder cards are plain, not buttons, so they do not look tappable.
            return c.sample && !isLiveEmpty ? (
              <button key={c.key} type="button" className="fp-card" onClick={sampleClick}>
                {inner}
              </button>
            ) : (
              <div key={c.key} className="fp-card">
                {inner}
              </div>
            );
          })}
        </div>
        {shown.length === 0 ? (
          (() => {
            const empty = resolveStallEmptyFilter(active, categoryTree);
            return (
              <div className="fp-empty" role="status">
                <p>No items in {empty.label} yet.</p>
                {active ? (
                  <button
                    type="button"
                    style={{ background: "none", border: 0, padding: "6px 2px", font: "inherit", fontWeight: 600, color: "inherit", textDecoration: "underline", textUnderlineOffset: 3, cursor: "pointer" }}
                    onClick={() => {
                      if (empty.resetValue) {
                        setCategory(empty.resetValue);
                      } else {
                        setCategory("");
                        setExpandedMainId(null);
                      }
                    }}
                  >
                    {empty.resetLabel}
                  </button>
                ) : null}
              </div>
            );
          })()
        ) : null}
      </section>
    ),

    share_stall: () => (
      <section key="share_stall" {...shell("share_stall", "fp-share")}>
        <div className="fp-share-card">
          <div className="fp-qr">
            <StallQRCode url={address} fallbackImageSrc={demoQr} alt={`QR code for ${name}`} />
          </div>
          <div>
            {shareHeading ? <h2>{shareHeading}</h2> : null}
            {shareCaption ? <p>{shareCaption}</p> : null}
            <div className="fp-share-actions">
              <button
                type="button"
                className="fp-btn"
                onClick={() => {
                  setNoticeAt("share");
                  if (!downloadStallQR(address, link.split(".")[0], demoQr)) {
                    setNotice("Your browser could not save the picture. Take a screenshot instead.");
                  }
                }}
              >
                <span>{downloadLabel || "Download QR"}</span>
              </button>
              <button
                type="button"
                className="fp-btn"
                onClick={() => {
                  setNoticeAt("share");
                  void copy(address);
                }}
              >
                <span>{copyLabel || "Copy link"}</span>
              </button>
            </div>
            {notice && noticeAt === "share" ? (
              <p className="fp-share-notice" role="status">
                {notice}
              </p>
            ) : null}
            <button type="button" className="fp-report-link" onClick={() => setReporting(true)}>
              {reportLabel}
            </button>
          </div>
        </div>
      </section>
    ),
  };

  const promo = (id: string) => function PromoSection() {
    const banner = sec(id);
    const src = str(banner.image);
    const heading = worded(banner.heading, id === "promo_banner" ? "Mirror finish" : "Violet tint", id === "promo_banner" ? "The collection" : "Browse all items", real);
    const line = worded(banner.eyebrow, "Y2K accessories", "", real);
    const label = worded(banner.buttonLabel, "Browse items", "Browse all items", real);
    return (
      <section key={id} {...shell(id, "fp-promo")}>
        {src ? <img src={src} alt="" /> : null}
        <div className="fp-promo-copy">
          {line ? <p>{line}</p> : null}
          {heading ? <h2>{heading}</h2> : null}
          {label ? (
            <a className="fp-btn" href={str(banner.buttonUrl) || "#fp-items"}>
              <span>{label}</span>
            </a>
          ) : null}
        </div>
      </section>
    );
  };
  // Off until the owner switches it on; sits in the page order like the other sections.
  render.newsletter = () => (
    <div key="newsletter" className="fp-newsletter-wrap" data-pc-section="newsletter" data-editor-section="newsletter">
      <EditorSectionMarker sectionId="newsletter" isPreview={Boolean(isPreview)}>
        <NewsletterSection
          settings={{ ...sec("newsletter"), variant: "stall" }}
          isPreview={Boolean(isPreview)}
          className="fp-newsletter"
          buttonClassName="fp-btn fp-btn-main"
          sectionStyle={sectionStyle("newsletter")}
        />
      </EditorSectionMarker>
    </div>
  );
  render.promo_banner = promo("promo_banner");
  render.promo_banner_2 = promo("promo_banner_2");
  render.section_photos = () => {
    const photos = sec("section_photos");
    const pairs = [
      { src: str(photos.firstPhoto), caption: worded(photos.firstCaption, "Zip detail", "Photo 1", real) },
      { src: str(photos.secondPhoto), caption: worded(photos.secondCaption, "Lens detail", "Photo 2", real) },
    ].filter((p) => p.src);
    return pairs.length ? (
      <section key="section_photos" {...shell("section_photos", "fp-photos")}>
        {pairs.map((p) => (
          <figure key={p.src}>
            <img src={p.src} alt={p.caption} />
            {p.caption ? <figcaption>{p.caption}</figcaption> : null}
          </figure>
        ))}
      </section>
    ) : null;
  };
  const backdrop = sec("page_background");
  const backdropImage = backdrop.enabled === true ? str(backdrop.image) : "";

  // Sections drawn elsewhere never join the page body.
  const inBody = (section: SectionRecord) => {
    switch (String(section?.type ?? "")) {
      case "stall_item_page": // the item page and the cart draw this one
      case "stall_backdrop": // painted behind the page, not listed in it
        return false;
      case "stall_promo_banner":
      case "stall_section_photos":
        return BODY.includes(String(section?.id ?? ""));
      default:
        return BODY.includes(String(section?.id ?? ""));
    }
  };
  const listed = sections.filter(inBody).map((s) => String(s?.id ?? ""));
  // The extra banners and photos start off, so they only show when the stall lists them.
  const order = listed.length ? listed : BODY.filter((id) => !id.startsWith("promo_") && id !== "section_photos" && id !== "newsletter");

  return (
    <div className="fp-page" style={backdropImage ? { backgroundImage: `url("${encodeURI(backdropImage)}")`, backgroundSize: "cover", backgroundPosition: "center top" } : undefined}>
      <FoilHeader text={header} page="home" active={active} onPick={setCategory} />
      <main className="fp-main fp-home">
        {order.map((id) => ((id === "newsletter" ? sec(id).enabled !== true : sec(id).enabled === false) ? null : render[id]?.() ?? null))}
      </main>
      <FoilFooter />
      <StallContactSheet mode={contact} onClose={() => setContact(null)} />
      <StallReportSheet open={reporting} onClose={() => setReporting(false)} title={reportLabel} />
    </div>
  );
}
