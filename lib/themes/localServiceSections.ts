/**
 * Reusable section schema builders for local-service website themes (e.g. Painter, Plumber).
 * Every field is editable in the owner editor and admin, uses website-only wording, and avoids
 * hardcoded copy — themes pass their own sample defaults via `defaults`.
 */
import type { EditorPageType, ThemeFieldDefinition, ThemeSectionDefinition } from "./types";

type Extra = Partial<ThemeFieldDefinition>;
const field = (type: ThemeFieldDefinition["type"]) =>
  (key: string, label: string, defaultValue: unknown, extra: Extra = {}): ThemeFieldDefinition =>
    ({ key, label, type, defaultValue, ...extra }) as ThemeFieldDefinition;

const text = field("text");
const area = field("textarea");
const url = field("url");
const img = field("image");
const list = (key: string, label: string, itemFields: ThemeFieldDefinition[], defaultValue: unknown[], maxItems = 12) =>
  ({ key, label, type: "repeater", itemFields, defaultValue, maxItems }) as ThemeFieldDefinition;

export interface LocalServiceSectionOpts {
  id?: string;
  type?: string;
  label?: string;
  description?: string;
  pages?: EditorPageType[];
  supportsToggle?: boolean;
  defaultEnabled?: boolean;
  defaults?: Record<string, unknown>;
}

function applyDefaults(fields: ThemeFieldDefinition[], defaults?: Record<string, unknown>): ThemeFieldDefinition[] {
  if (!defaults) return fields;
  return fields.map((f) =>
    Object.prototype.hasOwnProperty.call(defaults, f.key) ? { ...f, defaultValue: defaults[f.key] } : f
  );
}

export function createLocalServiceHeaderSection(opts: LocalServiceSectionOpts = {}): ThemeSectionDefinition {
  return {
    id: opts.id ?? "header",
    type: opts.type ?? "header",
    pages: opts.pages,
    label: opts.label ?? "Header and menu",
    description: opts.description ?? "Website name, optional emergency phone line, navigation links and button",
    supportsToggle: opts.supportsToggle ?? true,
    defaultEnabled: opts.defaultEnabled ?? true,
    fields: applyDefaults(
      [
        text("brandName", "Name in the header", ""),
        text("tagline", "Line under the name", ""),
        text("emergencyLabel", "Phone line label (optional)", ""),
        text("emergencyPhone", "Phone number in header (optional)", ""),
        text("ctaLabel", "Header button", "", { buttonColour: true }),
        url("ctaUrl", "Header button link", "/contact"),
        text("navHome", "Menu: Home", "Home"),
        text("navAbout", "Menu: About", "About"),
        text("navServices", "Menu: Services", "Services"),
        text("navWork", "Menu: Work", "Work"),
        text("navContact", "Menu: Contact", "Contact"),
        text("navBlog", "Menu: Blog", "Blog"),
        text("navBook", "Menu: Book", "Book"),
      ],
      opts.defaults
    ),
  };
}

export function createLocalServiceHeroSection(opts: LocalServiceSectionOpts = {}): ThemeSectionDefinition {
  return {
    id: opts.id ?? "hero",
    type: opts.type ?? "local_service_hero",
    pages: opts.pages ?? ["home"],
    label: opts.label ?? "Home: hero",
    description: opts.description ?? "Main introduction with call and quote buttons",
    supportsToggle: opts.supportsToggle ?? true,
    defaultEnabled: opts.defaultEnabled ?? true,
    fields: applyDefaults(
      [
        text("eyebrow", "Small label", ""),
        text("heading", "Main heading", ""),
        text("headingAccent", "Heading accent line (optional)", ""),
        area("intro", "Introduction", ""),
        text("callLabel", "Call button label", "", { buttonColour: true }),
        text("callPhone", "Call phone number", ""),
        text("quoteLabel", "Quote button label", "", { buttonColour: true }),
        url("quoteUrl", "Quote button link", "/contact"),
        img("image", "Hero photo", "", { helpText: "Recommended: at least 1200px wide" }),
        text("imageAlt", "Photo description", ""),
        list(
          "trustBadges",
          "Trust points (optional)",
          [text("label", "Text", ""), img("iconImage", "Badge image (optional)", "")],
          [],
          6
        ),
      ],
      opts.defaults
    ),
  };
}

export function createLocalServiceCallBannerSection(opts: LocalServiceSectionOpts = {}): ThemeSectionDefinition {
  return {
    id: opts.id ?? "call_banner",
    type: opts.type ?? "local_service_call_banner",
    pages: opts.pages ?? ["home", "services", "contact"],
    label: opts.label ?? "Call / emergency banner",
    description: opts.description ?? "Highlighted call-out strip with phone number and action button",
    supportsToggle: opts.supportsToggle ?? true,
    defaultEnabled: opts.defaultEnabled ?? true,
    fields: applyDefaults(
      [
        text("eyebrow", "Small label", ""),
        text("heading", "Heading", ""),
        area("description", "Supporting text", ""),
        text("availability", "Availability note (e.g. 24/7 or Mon–Sat)", ""),
        text("phoneLabel", "Phone label", ""),
        text("phoneNumber", "Phone number", ""),
        text("buttonLabel", "Button label", "", { buttonColour: true }),
        url("buttonUrl", "Button link (leave empty to call phone)", ""),
      ],
      opts.defaults
    ),
  };
}

export function createLocalServiceServicesGridSection(opts: LocalServiceSectionOpts = {}): ThemeSectionDefinition {
  return {
    id: opts.id ?? "services",
    type: opts.type ?? "local_service_services",
    pages: opts.pages ?? ["home", "services"],
    label: opts.label ?? "Services grid",
    description: opts.description ?? "Editable grid of services you offer",
    supportsToggle: opts.supportsToggle ?? true,
    defaultEnabled: opts.defaultEnabled ?? true,
    fields: applyDefaults(
      [
        text("eyebrow", "Small label", ""),
        text("heading", "Heading", ""),
        area("intro", "Introduction", ""),
        list(
          "items",
          "Services",
          [
            text("title", "Service name", ""),
            area("description", "Description", ""),
            text("priceNote", "Price note (optional)", ""),
            img("image", "Photo (optional)", ""),
            text("imageAlt", "Photo description", ""),
            text("linkLabel", "Link label (optional)", ""),
            url("linkUrl", "Link (optional)", "/contact"),
          ],
          [],
          12
        ),
        text("ctaLabel", "Section button (optional)", "", { buttonColour: true }),
        url("ctaUrl", "Section button link", "/services"),
      ],
      opts.defaults
    ),
  };
}

export function createLocalServiceBeforeAfterSection(opts: LocalServiceSectionOpts = {}): ThemeSectionDefinition {
  return {
    id: opts.id ?? "before_after",
    type: opts.type ?? "local_service_before_after",
    pages: opts.pages ?? ["home", "work"],
    label: opts.label ?? "Before & after gallery",
    description: opts.description ?? "Interactive before and after project comparisons",
    supportsToggle: opts.supportsToggle ?? true,
    defaultEnabled: opts.defaultEnabled ?? true,
    fields: applyDefaults(
      [
        text("eyebrow", "Small label", ""),
        text("heading", "Heading", ""),
        area("intro", "Introduction", ""),
        text("beforeLabel", "Before label", "Before"),
        text("afterLabel", "After label", "After"),
        text("splitLabel", "50 / 50 button label", "50 / 50"),
        list(
          "items",
          "Before & after projects",
          [
            text("title", "Project title", ""),
            text("category", "Category or location", ""),
            area("summary", "Short summary", ""),
            img("beforeImage", "Before photo", ""),
            text("beforeAlt", "Before photo description", ""),
            img("afterImage", "After photo", ""),
            text("afterAlt", "After photo description", ""),
          ],
          [],
          12
        ),
      ],
      opts.defaults
    ),
  };
}

export function createLocalServiceProcessSection(opts: LocalServiceSectionOpts = {}): ThemeSectionDefinition {
  return {
    id: opts.id ?? "process",
    type: opts.type ?? "local_service_process",
    pages: opts.pages ?? ["home", "services"],
    label: opts.label ?? "Process steps",
    description: opts.description ?? "Step-by-step overview of how a job runs",
    supportsToggle: opts.supportsToggle ?? true,
    defaultEnabled: opts.defaultEnabled ?? true,
    fields: applyDefaults(
      [
        text("eyebrow", "Small label", ""),
        text("heading", "Heading", ""),
        area("intro", "Introduction", ""),
        list(
          "items",
          "Steps",
          [
            text("stepNumber", "Step number (optional)", ""),
            text("title", "Step title", ""),
            area("description", "Description", ""),
          ],
          [],
          8
        ),
      ],
      opts.defaults
    ),
  };
}

export function createLocalServiceReviewsSection(opts: LocalServiceSectionOpts = {}): ThemeSectionDefinition {
  return {
    id: opts.id ?? "reviews",
    type: opts.type ?? "local_service_reviews",
    pages: opts.pages ?? ["home", "about"],
    label: opts.label ?? "Customer reviews",
    description: opts.description ?? "Editable client reviews and feedback",
    supportsToggle: opts.supportsToggle ?? true,
    defaultEnabled: opts.defaultEnabled ?? true,
    fields: applyDefaults(
      [
        text("eyebrow", "Small label", ""),
        text("heading", "Heading", ""),
        area("intro", "Introduction", ""),
        list(
          "items",
          "Reviews",
          [
            area("quote", "Review quote", ""),
            text("author", "Name", ""),
            text("location", "Town or job type", ""),
            { key: "rating", label: "Stars (1 to 5, 0 to hide)", type: "number", defaultValue: 5, min: 0, max: 5, step: 1 },
          ],
          [],
          12
        ),
      ],
      opts.defaults
    ),
  };
}

export function createLocalServiceAreasSection(opts: LocalServiceSectionOpts = {}): ThemeSectionDefinition {
  return {
    id: opts.id ?? "service_areas",
    type: opts.type ?? "local_service_areas",
    pages: opts.pages ?? ["home", "contact"],
    label: opts.label ?? "Service areas",
    description: opts.description ?? "Towns, postcodes and regions you cover",
    supportsToggle: opts.supportsToggle ?? true,
    defaultEnabled: opts.defaultEnabled ?? true,
    fields: applyDefaults(
      [
        text("eyebrow", "Small label", ""),
        text("heading", "Heading", ""),
        area("intro", "Introduction", ""),
        list(
          "areas",
          "Areas covered",
          [text("name", "Town or area", ""), text("detail", "Postcode or note (optional)", "")],
          [],
          20
        ),
        text("note", "Footer note (optional)", ""),
        text("ctaLabel", "Button label (optional)", "", { buttonColour: true }),
        url("ctaUrl", "Button link", "/contact"),
      ],
      opts.defaults
    ),
  };
}

export function createLocalServiceFaqSection(opts: LocalServiceSectionOpts = {}): ThemeSectionDefinition {
  return {
    id: opts.id ?? "faq",
    type: opts.type ?? "local_service_faq",
    pages: opts.pages ?? ["home", "services"],
    label: opts.label ?? "Questions (FAQ)",
    description: opts.description ?? "Common visitor questions and answers",
    supportsToggle: opts.supportsToggle ?? true,
    defaultEnabled: opts.defaultEnabled ?? true,
    fields: applyDefaults(
      [
        text("eyebrow", "Small label", ""),
        text("heading", "Heading", ""),
        area("intro", "Introduction", ""),
        list(
          "items",
          "Questions",
          [text("question", "Question", ""), area("answer", "Answer", "")],
          [],
          12
        ),
      ],
      opts.defaults
    ),
  };
}

export function createLocalServiceQuoteFormSection(opts: LocalServiceSectionOpts = {}): ThemeSectionDefinition {
  return {
    id: opts.id ?? "quote_form",
    type: opts.type ?? "local_service_quote_form",
    pages: opts.pages ?? ["home", "contact"],
    label: opts.label ?? "Quote & contact form",
    description: opts.description ?? "Enquiry form that sends directly to your dashboard Messages",
    supportsToggle: opts.supportsToggle ?? true,
    defaultEnabled: opts.defaultEnabled ?? true,
    fields: applyDefaults(
      [
        text("eyebrow", "Small label", ""),
        text("heading", "Heading", ""),
        area("intro", "Introduction", ""),
        text("phoneLabel", "Phone label", "Phone"),
        text("phone", "Public phone number", ""),
        text("emailLabel", "Email label", "Email"),
        text("email", "Public email", ""),
        text("hoursLabel", "Hours label", "Hours"),
        text("hours", "Opening hours", ""),
        text("locationLabel", "Location label", "Area"),
        text("location", "Base location", ""),
        text("formTitle", "Form heading", "Request a quote"),
        text("nameLabel", "Name field label", "Your name"),
        text("emailFieldLabel", "Email field label", "Email address"),
        text("phoneFieldLabel", "Phone field label (leave empty to hide)", "Phone number"),
        text("areaLabel", "Postcode / area field label (leave empty to hide)", "Postcode or town"),
        text("serviceLabel", "Service choice label (leave empty to hide)", "What do you need?"),
        text("servicePlaceholder", "Service choice prompt", "Choose an option"),
        list("serviceOptions", "Service choices", [text("label", "Choice", "")], [], 10),
        text("messageLabel", "Message field label", "Tell us about the job"),
        text("buttonLabel", "Send button", "Send request", { buttonColour: true }),
        text("sendingLabel", "Sending button label", "Sending..."),
        text("successText", "Shown after sending", "Thank you. Your request has been sent."),
        text("previewBlockedText", "Shown in editor preview", "This is a preview, so nothing is sent."),
      ],
      opts.defaults
    ),
  };
}

export function createLocalServiceLatestPostsSection(opts: LocalServiceSectionOpts = {}): ThemeSectionDefinition {
  return {
    id: "latest_posts",
    type: opts.type ?? "local_service_latest_posts",
    pages: opts.pages ?? ["home"],
    label: opts.label ?? "Latest posts",
    description: opts.description ?? "Shows your latest blog posts on plans that include the blog",
    supportsToggle: opts.supportsToggle ?? true,
    defaultEnabled: opts.defaultEnabled ?? true,
    fields: applyDefaults(
      [
        text("eyebrow", "Small label", "Journal"),
        text("title", "Heading", "Latest posts."),
        text("intro", "Short intro (optional)", "News, tips and updates from our team."),
        {
          key: "order",
          label: "Which posts to show",
          type: "select",
          defaultValue: "newest",
          options: [
            { value: "newest", label: "Newest first (automatic)" },
            { value: "chosen", label: "Choose posts" },
          ],
          hint: "Newest first always shows your latest published posts. Write them in Blog; drafts and scheduled posts never show.",
        },
        {
          key: "limit",
          label: "How many posts to show",
          type: "number",
          defaultValue: 3,
          min: 1,
          max: 12,
          step: 1,
          hint: "Type a number from 1 to 12.",
          visibleWhen: { field: "order", notEquals: "chosen" },
        },
        {
          key: "chosen",
          label: "Your chosen posts",
          type: "post_multi",
          defaultValue: [],
          max: 12,
          hint: "Pick published posts, then drag them into the order you want.",
          visibleWhen: { field: "order", equals: "chosen" },
        },
        text("buttonLabel", "Button (links to your blog)", "View all posts", { buttonColour: true }),
      ],
      opts.defaults
    ),
  };
}
