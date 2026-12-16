import type { EditorPageType, ThemeDefinition, ThemeFieldDefinition, ThemeSectionDefinition } from "@/lib/themes/types";
import { createAnnouncementBarSection } from "@/lib/themes/sectionBuilders";
import {
  createLocalServiceHeaderSection,
  createLocalServiceLatestPostsSection,
} from "@/lib/themes/localServiceSections";

const HERO_IMG = "/themes/painter/hero-drawing-room.png";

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

const PAGES: Record<string, EditorPageType[]> = {
  services: ["home", "services"],
  cta: ["home", "about", "services", "work"],
  about_page: ["about"],
  services_page: ["services"],
  work_page: ["work"],
  project_page: ["work"],
  contact_page: ["contact"],
};

const section = (
  id: string,
  label: string,
  fields: ThemeFieldDefinition[],
  toggle = false,
  extra: Partial<ThemeSectionDefinition> = {}
) => ({
  id,
  pages: PAGES[id] ?? (["home"] as EditorPageType[]),
  type: id === "header" || id === "footer" ? id : `painter_${id}`,
  label,
  supportsToggle: toggle,
  defaultEnabled: true,
  fields,
  ...extra,
});

export const theme: ThemeDefinition = {
  code: "painter",
  name: "Painter",
  version: 1,
  description: "Alder & Ochre: a refined local-service website theme for painters and decorators.",
  minPlan: "Entry Website",
  starterPages: ["Work", "Contact", "About", "Services"],
  publishStarterPages: true,
  websiteOnly: true,
  editorPages: [
    { key: "home", label: "Home" },
    { key: "about", label: "About" },
    { key: "services", label: "Services" },
    { key: "work", label: "Projects" },
    { key: "contact", label: "Contact" },
  ],

  buttonLooks: {
    main: {
      fill: "accent",
      text: "accentText",
      hint: "Main pill buttons: header CTA, hero CTA, and quote form submit button.",
    },
    second: {
      fill: "text",
      text: "background",
      hint: "Dark pill buttons: secondary actions and the quote confirmation button.",
    },
  },

  editableTokens: [
    { key: "background", label: "Paper Colour", type: "color", defaultValue: "#F7F3EB" },
    { key: "surface", label: "Soft Colour", type: "color", defaultValue: "#E7DCCA" },
    { key: "text", label: "Ink Colour", type: "color", defaultValue: "#122638" },
    { key: "muted", label: "Secondary Text Colour", type: "color", defaultValue: "#53606D" },
    { key: "accent", label: "Accent Colour", type: "color", defaultValue: "#D9AA47" },
    { key: "accentText", label: "Text on Accent", type: "color", defaultValue: "#122638" },
    { key: "border", label: "Rule Colour", type: "color", defaultValue: "#BDB4A4" },
    { key: "headingFont", label: "Display Font", type: "font", defaultValue: "Instrument Serif" },
    { key: "bodyFont", label: "Body Font", type: "font", defaultValue: "Inter" },
    { key: "labelFont", label: "Label Font (Mono)", type: "font", defaultValue: "IBM Plex Mono" },
    { key: "radius", label: "Corner Radius (px)", type: "text", defaultValue: "0" },
    { key: "buttonStyle", label: "Button Style", type: "text", defaultValue: "pill" },
  ],

  editableSections: [
    createAnnouncementBarSection({ defaultEnabled: false, website: true }),
    createLocalServiceHeaderSection({
      defaults: {
        brandName: "Alder & Ochre",
        tagline: "",
        emergencyLabel: "",
        emergencyPhone: "",
        ctaLabel: "Get a quote",
        ctaUrl: "/contact",
        navHome: "Home",
        navAbout: "About",
        navServices: "Services",
        navWork: "Projects",
        navContact: "Contact",
        navBlog: "Blog",
      },
    }),
    section("hero", "Home: hero", [
      text("eyebrow", "Small label", "PAINTING & DECORATING"),
      text("firstName", "Heading, first line", "Make room"),
      text("lastName", "Heading, second line", "for better colour."),
      area("intro", "Introduction", "Painting, wallpapering and finishes, with the preparation done properly."),
      text("buttonLabel", "Quote button", "Request a quote", { buttonColour: true }),
      url("buttonUrl", "Quote button link", "/contact"),
      text("callLabel", "Call button (optional)", ""),
      text("callPhone", "Call phone number (optional)", ""),
      img("photo", "Hero photo", HERO_IMG, { helpText: "Recommended: 1672×941px full-bleed photo" }),
      text("photoAlt", "Photo description", "Midnight blue drawing room with painted panelling and sash windows"),
    ], true),
    createLocalServiceLatestPostsSection({
      type: "painter_latest_posts",
      defaults: {
        eyebrow: "Journal",
        title: "Latest posts",
        intro: "",
        buttonLabel: "View all posts",
      },
    }),
    section("about_page", "About page", [
      text("eyebrow", "Label", "About"),
      text("title", "Heading", "Alder & Ochre Decorating"),
      area("intro", "Introduction", "Careful preparation, tidy daily clean-ups, and durable paints for homes and workspaces."),
    ]),
    section("services_page", "Services page", [
      text("eyebrow", "Label", "Services"),
      text("title", "Heading", "Good work starts with good preparation"),
      area("intro", "Introduction", "Clear scope, dust-extracted preparation, and written fixed quotes."),
    ]),
    section("work_page", "Projects page", [
      text("eyebrow", "Label", "Projects"),
      text("title", "Heading", "Selected projects"),
      area("intro", "Introduction", "Recent interior, exterior and wallpapering work."),
      text("filterAll", "Filter: show everything", "All projects"),
      text("emptyText", "Shown when there are no projects", "Projects are on their way."),
      text("closeLabel", "Picture viewer: close button", "Close"),
      text("previousLabel", "Picture viewer: previous button", "Previous picture"),
      text("nextLabel", "Picture viewer: next button", "Next picture"),
    ]),
    section("project_page", "Project page", [
      text("eyebrow", "Label before the category", "Projects"),
      text("sectionLabel", "Story label", "The project"),
      text("galleryLabel", "Gallery label", "Gallery"),
      text("galleryTitle", "Gallery heading", "The details"),
      text("nextLabel", "Next project label", "Next project"),
      text("nextButton", "Next project button", "View project", { buttonColour: true }),
    ], false, { reorderable: false, previewPage: "project" }),
    section("contact_page", "Contact / Get a quote", [
      text("eyebrow", "Label", "CONTACT"),
      text("title", "Heading", "Get a quote"),
      area("intro", "Introduction", "Tell us where you’re based and what you’d like done."),
      text("noteTitle", "Side note heading", "Planning a job?"),
      area("noteBody", "Side note text", "A few details help us give you a useful reply. Tell us what needs doing, where the property is and when you’d like to start."),
      text("emailLabel", "Email label", "Email"),
      text("email", "Public email (optional)", ""),
      text("phoneLabel", "Phone label", "Phone"),
      text("phone", "Phone number (optional)", ""),
      text("locationLabel", "Location label", "Area"),
      text("location", "Base location (optional)", ""),
      text("formTitle", "Form heading (optional)", ""),
      text("nameLabel", "Name field", "Full name"),
      text("namePlaceholder", "Name placeholder", "Your name"),
      text("emailFieldLabel", "Email field", "Email address"),
      text("emailPlaceholder", "Email placeholder", "you@example.com"),
      text("postcodeLabel", "Postcode field (leave empty to hide)", "Postcode"),
      text("postcodePlaceholder", "Postcode placeholder", "Your postcode"),
      text("needLabel", "Service field (leave empty to hide)", "Service"),
      text("needPlaceholder", "Service prompt", "Choose a service"),
      list("needOptions", "Services", [text("label", "Service", "")], [
        { label: "Interior painting" },
        { label: "Exterior painting" },
        { label: "Wallpaper & finishes" },
        { label: "Something else" },
      ], 10),
      text("messageLabel", "Message field", "What would you like done?"),
      text("messagePlaceholder", "Message placeholder", "Tell us about the rooms or surfaces"),
      text("buttonLabel", "Send button", "Send my enquiry", { buttonColour: true }),
      text("successTitle", "Success heading", "Your enquiry is in."),
      area("successText", "Success message", "Thanks for getting in touch. We’ll reply using the email address you provided."),
      text("successButtonLabel", "Success button", "Back to home", { buttonColour: true }),
      url("successButtonUrl", "Success button link", "/"),
    ]),
    section("footer", "Footer and social links", [
      text("line", "Line under the name", "Interior painting, exterior decorating and wallpapering."),
      url("instagramUrl", "Instagram link", "", { helpText: "Empty = uses the website's social links", placeholder: "Paste your Instagram link" }),
      url("linkedinUrl", "LinkedIn link", "", { helpText: "Empty = uses the website's social links", placeholder: "Paste your LinkedIn link" }),
    ]),
  ],

  brandingSpec: {
    logo: { recommendedSize: "400 × 100 px", maxWidth: 1000, maxHeight: 300, maxBytesMb: 5 },
    colorPresets: [
      { name: "Alder & Ochre", background: "#F7F3EB", surface: "#E7DCCA", text: "#122638", accent: "#D9AA47", accentText: "#122638" },
      { name: "Midnight", background: "#102233", surface: "#122638", text: "#F7F3EB", accent: "#D9AA47", accentText: "#122638" },
      { name: "Chalk", background: "#FFFFFF", surface: "#F3F3EE", text: "#171915", accent: "#122638", accentText: "#F7F3EB" },
      { name: "Mono", background: "#F7F3EB", surface: "#E7DCCA", text: "#122638", accent: "#102233", accentText: "#F7F3EB" },
    ],
  },
};

export default theme;
