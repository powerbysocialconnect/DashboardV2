import type { EditorPageType, ThemeDefinition, ThemeFieldDefinition, ThemeSectionDefinition } from "@/lib/themes/types";
import { createAnnouncementBarSection } from "@/lib/themes/sectionBuilders";
import {
  createLocalServiceHeaderSection,
  createLocalServiceLatestPostsSection,
} from "@/lib/themes/localServiceSections";

const HERO_IMG = "/themes/painter/hero-drawing-room.webp";

type Extra = Partial<ThemeFieldDefinition>;
const field = (type: ThemeFieldDefinition["type"]) =>
  (key: string, label: string, defaultValue: unknown, extra: Extra = {}): ThemeFieldDefinition =>
    ({ key, label, type, defaultValue, ...extra }) as ThemeFieldDefinition;
const text = field("text");
const area = field("textarea");
const url = field("url");
const img = field("image");
const bool = field("boolean");

const list = (key: string, label: string, itemFields: ThemeFieldDefinition[], defaultValue: unknown[], maxItems = 12) =>
  ({ key, label, type: "repeater", itemFields, defaultValue, maxItems }) as ThemeFieldDefinition;

const PAGES: Record<string, EditorPageType[]> = {
  services: ["home", "services"],
  latest_posts: ["home", "work", "contact"],
  cta: ["home", "about", "services", "work", "contact"],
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
        emergencyPhone: "01632 960 146",
        ctaLabel: "Get a quote",
        ctaUrl: "/contact",
        navHome: "Home",
        navAbout: "About",
        navServices: "Services",
        navWork: "Projects",
        navContact: "Contact",
        navBlog: "Blog",
        navBook: "Book",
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
    section("trust", "Home: trust row", [
      list("items", "Trust items", [
        text("title", "Headline", ""),
        text("subtitle", "Subtitle", ""),
        bool("claim", "Sample claim (hidden on live websites)", true),
        bool("isDemo", "Demo content", true),
      ], [
        { title: "Careful prep", subtitle: "Every surface prepared", claim: false, isDemo: false },
        { title: "Clear scope", subtitle: "Agreed before starting", claim: false, isDemo: false },
        { title: "Clean finish", subtitle: "Interior and exterior", claim: false, isDemo: false },
        { title: "Tidy work", subtitle: "Floors and edges protected", claim: false, isDemo: false },
      ], 6),
    ], true),
    section("services", "Home: services", [
      text("eyebrow", "Label", "SERVICES"),
      text("title", "Heading", "Good work starts with good preparation"),
      list("items", "Services", [
        text("title", "Title", ""),
        area("description", "Description", ""),
        img("photo", "Photo", ""),
        text("photoAlt", "Photo description", ""),
        url("linkUrl", "Link", "/services"),
      ], [
        {
          title: "Interior painting",
          description: "Walls, ceilings and woodwork, with care taken over the preparation.",
          photo: "/themes/painter/home/services/interior-roller.webp",
          photoAlt: "Decorator rolling warm neutral paint onto an interior wall",
          linkUrl: "/services#interior",
        },
        {
          title: "Exterior decorating",
          description: "Paintwork for front doors, windows and exterior timber.",
          photo: "/themes/painter/home/services/exterior-prep.webp",
          photoAlt: "Decorator preparing exterior window masonry and timber",
          linkUrl: "/services#exterior",
        },
        {
          title: "Wallpaper & finishes",
          description: "Pattern matching, wall preparation and decorative finishes.",
          photo: "/themes/painter/home/services/wallpaper-hanging.webp",
          photoAlt: "Smoothing botanical wallpaper along a matched seam",
          linkUrl: "/services#wallpapering",
        },
      ], 6),
    ], true),
    section("featured", "Home: featured craft", [
      text("title", "Heading", "A finish that holds up close"),
      area("body", "Description", "Care shows around the corners and edges. We plan the preparation and finish for each surface."),
      text("buttonLabel", "Button", "View projects", { buttonColour: true }),
      url("buttonUrl", "Button link", "/work"),
      img("photo", "Photo", "/themes/painter/home/featured-work/painted-trim.webp"),
      text("photoAlt", "Photo description", "Fine brush painting timber door trim"),
    ], true),
    section("recent_projects", "Home: recent projects", [
      text("title", "Heading", "Recent projects"),
      list("items", "Projects", [
        text("title", "Title", ""),
        area("description", "Description", ""),
        img("photo", "Photo", ""),
        text("photoAlt", "Photo description", ""),
        url("linkUrl", "Link", "/work"),
        bool("isDemo", "Demo project (hidden on live websites)", true),
      ], [
        {
          title: "An olive sitting room",
          description: "A deeper colour for the room with the best light.",
          photo: "/themes/painter/home/recent-projects/olive-lounge.webp",
          photoAlt: "Olive green painted sitting room with warm lamp light",
          linkUrl: "/work#olive-sitting-room",
          isDemo: true,
        },
        {
          title: "A front door in brick red",
          description: "Fresh colour and a durable finish on original woodwork.",
          photo: "/themes/painter/home/recent-projects/red-front-door.webp",
          photoAlt: "Brick red painted timber front door with brass hardware",
          linkUrl: "/work#brick-red-door",
          isDemo: true,
        },
        {
          title: "A patterned bedroom",
          description: "A soft botanical print with painted trim.",
          photo: "/themes/painter/home/recent-projects/sage-bedroom.webp",
          photoAlt: "Bedroom with soft botanical wallpaper and painted woodwork",
          linkUrl: "/work#patterned-bedroom",
          isDemo: true,
        },
      ], 6),
    ], true),
    section("process", "Home: how we work", [
      text("title", "Heading", "How we work"),
      list("items", "Steps", [
        text("stepLabel", "Step label", ""),
        text("title", "Title", ""),
        area("description", "Description", ""),
      ], [
        {
          stepLabel: "STEP 01",
          title: "Walk through the rooms",
          description: "We take a look at the surfaces, talk through the finish and confirm what is included.",
        },
        {
          stepLabel: "STEP 02",
          title: "Prepare with care",
          description: "We protect floors and furniture, fill visible defects and prepare the surfaces for paint.",
        },
        {
          stepLabel: "STEP 03",
          title: "Paint and check the finish",
          description: "We apply the agreed finish, clear up and walk through the work with you.",
        },
      ], 6),
    ], true),
    section("reviews", "Home: notes & highlights", [
      text("title", "Heading", "What to expect"),
      text("summaryText", "Summary", "A straightforward approach to every decorating job"),
      list("items", "Highlights", [
        text("rating", "Stars (1-5, optional)", ""),
        area("quote", "Note or quote", ""),
        text("author", "Label or author", ""),
        text("location", "Area (optional)", ""),
        bool("isDemo", "Sample item", false),
      ], [
        {
          rating: "",
          quote: "Careful preparation around skirting, panelling and woodwork before the first coat goes on.",
          author: "SURFACE PREP",
          location: "",
          isDemo: false,
        },
        {
          rating: "",
          quote: "Clear colour and finish advice, with clean daily pack-down at the end of each day.",
          author: "TIDY WORK",
          location: "",
          isDemo: false,
        },
        {
          rating: "",
          quote: "Clean pattern matching on feature walls, hallways and alcoves with durable trade finishes.",
          author: "WALLPAPER & FINISHES",
          location: "",
          isDemo: false,
        },
      ], 8),
    ], true),
    section("faq", "Home: FAQ", [
      text("title", "Heading", "Frequently asked questions"),
      list("items", "Questions", [
        text("question", "Question", ""),
        area("answer", "Answer", ""),
      ], [
        {
          question: "Can I stay at home while you paint?",
          answer: "We agree a room-by-room plan and let you know when freshly painted areas need time to dry.",
        },
        {
          question: "Do I need to supply the paint?",
          answer: "No. We can supply trade-grade emulsions and woodwork paints, or work with colours you have already chosen.",
        },
        {
          question: "How long does an average room take?",
          answer: "Most single bedrooms or living rooms take two to three days including surface preparation and drying time.",
        },
        {
          question: "How do quotes work?",
          answer: "Send us a few details about the rooms or surfaces and we will arrange a visit and confirm the scope.",
        },
        {
          question: "How do you protect floors and furniture?",
          answer: "We cover floors and furniture with clean dust sheets and mask edges carefully before preparation begins.",
        },
      ], 10),
    ], true),
    section("areas", "Home: areas covered", [
      text("title", "Heading", "Areas covered"),
      area("body", "Description", "Based around Alderwick, with work in neighbouring villages. Share your postcode and we'll confirm whether we can help."),
      text("buttonLabel", "Button", "Get a quote", { buttonColour: true }),
      url("buttonUrl", "Button link", "/contact"),
    ], true),
    createLocalServiceLatestPostsSection({
      type: "painter_latest_posts",
      pages: ["home", "work", "contact"],
      defaults: {
        eyebrow: "",
        title: "Latest posts",
        intro: "",
        buttonLabel: "View all posts",
      },
    }),
    section("cta", "Planning CTA band", [
      text("title", "Heading", "Planning a room?"),
      text("buttonLabel", "Button", "Get a quote", { buttonColour: true }),
      url("buttonUrl", "Button link", "/contact"),
    ], true),
    section("about_page", "About page", [
      text("eyebrow", "Label", "About"),
      text("title", "Heading", "Alder & Ochre Decorating"),
      area("intro", "Introduction", "Careful preparation, tidy daily clean-ups, and durable paints for homes and workspaces."),
    ]),
    section("services_page", "Services page", [
      text("eyebrow", "Label", "Services"),
      text("title", "Heading", "Good work starts with good preparation"),
      area("intro", "Introduction", "Clear scope, careful surface preparation, and straightforward communication."),
    ]),
    section("work_page", "Projects page", [
      text("eyebrow", "Label", "PROJECTS"),
      text("title", "Heading", "Before and after"),
      area("intro", "Introduction", "A closer look at how colour and careful preparation change a room."),
      text("beforeLabel", "Before label", "Before"),
      text("afterLabel", "After label", "After"),
      img("beforePhoto", "Before photo", "/themes/painter/projects/before-after/hallway-before.webp"),
      text("beforeAlt", "Before photo description", "Hallway before decorating with stripped plaster and worn panelling"),
      img("afterPhoto", "After photo", "/themes/painter/projects/before-after/hallway-after.webp"),
      text("afterAlt", "After photo description", "Hallway after decorating with navy painted panelling and warm upper walls"),
      text("featuredEyebrow", "Featured label", "FEATURED PROJECT"),
      text("featuredTitle", "Featured heading", "A hallway with its details back"),
      area("featuredBody", "Featured description", "Navy woodwork brings out the original panelling. A lighter upper wall lets the daylight reach the stairs."),
      text("exploreTitle", "Gallery heading", "Explore projects"),
      text("filterAll", "Filter: show everything", "All"),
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
      text("sendingLabel", "Sending button text", "Sending..."),
      text("successTitle", "Success heading", "Your enquiry is in."),
      area("successText", "Success message", "Thanks for getting in touch. We’ll reply using the email address you provided."),
      text("successButtonLabel", "Success button", "Back to home", { buttonColour: true }),
      url("successButtonUrl", "Success button link", "/"),
    ]),
    section("footer", "Footer and social links", [
      text("line", "Line under the name", "Interior painting, exterior decorating and wallpapering."),
      text("contactLabel", "Contact heading", "GET IN TOUCH"),
      text("phone", "Phone", "01632 960 146"),
      text("email", "Email", "hello@alder-ochre.example"),
      text("area", "Area", "Alderwick and nearby villages"),
      text("hours", "Hours", "Mon–Fri · 8 am–5 pm"),
      text("copyright", "Copyright line", "© 2026 Alder & Ochre"),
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
