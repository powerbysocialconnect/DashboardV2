import type { EditorPageType, ThemeDefinition, ThemeFieldDefinition, ThemeSectionDefinition } from "@/lib/themes/types";
import { createAnnouncementBarSection } from "@/lib/themes/sectionBuilders";
import {
  createLocalServiceHeaderSection,
  createLocalServiceLatestPostsSection,
} from "@/lib/themes/localServiceSections";

const HERO_IMG = "/themes/plumber/home/hero/utility-room-callout.webp";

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
  type: id === "header" || id === "footer" ? id : `plumber_${id}`,
  label,
  supportsToggle: toggle,
  defaultEnabled: true,
  fields,
  ...extra,
});

export const theme: ThemeDefinition = {
  code: "plumber",
  name: "Plumber",
  version: 1,
  description: "Bracken Pipe & Heat: a local-service website theme for plumbers and heating engineers.",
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
      hint: "Main pill buttons: header quote CTA and secondary quote actions.",
    },
    second: {
      fill: "text",
      text: "background",
      hint: "Dark navy pill buttons: hero call button and quick quote submit.",
    },
  },

  editableTokens: [
    { key: "background", label: "Paper Colour", type: "color", defaultValue: "#FFFFFF" },
    { key: "surface", label: "Soft Surface Colour", type: "color", defaultValue: "#F3F5F7" },
    { key: "text", label: "Navy Ink Colour", type: "color", defaultValue: "#10243B" },
    { key: "muted", label: "Secondary Text Colour", type: "color", defaultValue: "#4A5B6E" },
    { key: "accent", label: "Yellow Accent Colour", type: "color", defaultValue: "#FFD52A" },
    { key: "accentText", label: "Text on Accent", type: "color", defaultValue: "#10243B" },
    { key: "border", label: "Rule Colour", type: "color", defaultValue: "#DCE2E8" },
    { key: "headingFont", label: "Display Font", type: "font", defaultValue: "Barlow Condensed" },
    { key: "bodyFont", label: "Body Font", type: "font", defaultValue: "General Sans" },
    { key: "labelFont", label: "Label Font (Mono)", type: "font", defaultValue: "JetBrains Mono" },
    { key: "radius", label: "Corner Radius (px)", type: "text", defaultValue: "16" },
    { key: "buttonStyle", label: "Button Style", type: "text", defaultValue: "pill" },
  ],

  editableSections: [
    createAnnouncementBarSection({ defaultEnabled: false, website: true }),
    createLocalServiceHeaderSection({
      defaults: {
        brandName: "Bracken Pipe & Heat",
        tagline: "",
        emergencyLabel: "Emergency plumbing? Call",
        emergencyPhone: "01632 960 214",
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
      text("eyebrow", "Small label", "PLUMBING, HEATING & BATHROOMS"),
      text("heading", "Main heading", "Fast, friendly plumbing when you need it"),
      area("intro", "Introduction", "Local help with leaks, boilers and bathroom plumbing."),
      text("callLabel", "Call button label", "Call 01632 960 214", { buttonColour: true }),
      text("callPhone", "Call phone number", "01632 960 214"),
      img("photo", "Hero photo", HERO_IMG, { helpText: "Recommended: 1400×900px WebP photo under 150 KB" }),
      text("photoAlt", "Photo description", "Plumber fitting pipework under a kitchen sink"),
      text("photoFocalDesktop", "Photo focal point (desktop)", "100% 50%"),
      text("photoFocalMobile", "Photo focal point (mobile)", "90% 50%"),
    ], true),
    section("trust", "Home: trust strip", [
      text("ariaLabel", "Section label (for screen readers)", "Key assurances"),
      list("items", "Trust items", [
        text("icon", "Icon (shield-check, star, clock-3, check, phone, map-pin)", "check"),
        text("title", "Title", ""),
        text("subtitle", "Subtitle", ""),
        bool("claim", "Requires owner verification (hidden on live until edited)", false),
        bool("hidden", "Hide item", false),
      ], [
        {
          icon: "shield-check",
          title: "Registered engineer",
          subtitle: "Reg. no. 000000 (demo)",
          claim: true,
          hidden: false,
        },
        {
          icon: "star",
          title: "",
          subtitle: "Sample rating",
          claim: true,
          hidden: false,
        },
        {
          icon: "clock-3",
          title: "Same-day call-outs",
          subtitle: "Demo availability",
          claim: true,
          hidden: false,
        },
        {
          icon: "check",
          title: "Fixed prices agreed first",
          subtitle: "Before work begins",
          claim: false,
          hidden: false,
        },
      ], 6),
    ], true),
    section("services", "Home & Services: plumbing services", [
      text("title", "Heading", "Plumbing services"),
      area("intro", "Introduction", "Get help with an urgent problem or plan your next installation."),
      img("photo", "Section photo", "/themes/plumber/home/services/under-sink-repair.webp", {
        helpText: "Recommended: 1200×900px WebP photo under 150 KB",
      }),
      text("photoAlt", "Photo description", "Plumber turning a red stopcock isolation valve"),
      text("photoFocalDesktop", "Photo focal point (desktop)", "50% 50%"),
      text("photoFocalMobile", "Photo focal point (mobile)", "50% 50%"),
      list("items", "Service badges (also feeds the Services dropdown)", [
        text("icon", "Icon (tap, boiler, bath, burst-pipe)", "tap"),
        text("slug", "Detail page slug", ""),
        text("title", "Label", ""),
        img("photo", "Card photo", ""),
        text("photoAlt", "Photo description", ""),
        text("photoFocalDesktop", "Photo focal point (desktop)", "50% 50%"),
        text("photoFocalMobile", "Photo focal point (mobile)", "50% 50%"),
        area("features", "Included points (one per line)", ""),
        text("buttonLabel", "Card button label", "View service"),
        url("linkUrl", "Link target", "/services"),
        text("detailEyebrow", "Detail page small label", ""),
        text("detailHeading", "Detail page heading", ""),
        area("detailIntro", "Detail page intro", ""),
        img("detailPhoto", "Detail page header photo", ""),
        text("detailPhotoAlt", "Detail page photo description", ""),
        area("includedPoints", "Detail page: What's included (one per line)", ""),
        area("signsPoints", "Detail page: Signs you need this (one per line)", ""),
        text("callCardEyebrow", "Detail page: Call card label", ""),
        bool("hidden", "Hide service", false),
      ], [
        {
          icon: "tap",
          slug: "repairs",
          title: "Repairs",
          photo: "/themes/plumber/services/repairs/tap-repair.webp",
          photoAlt: "Plumber tightening brass tap pipework with a wrench",
          photoFocalDesktop: "50% 50%",
          photoFocalMobile: "50% 50%",
          features: "Leaking taps and fittings\nAccessible pipework\nSink traps and wastes",
          buttonLabel: "View service",
          linkUrl: "/services?service=repairs",
          detailEyebrow: "SERVICES / REPAIRS",
          detailHeading: "Plumbing repairs",
          detailIntro: "Help with leaks, fittings and domestic pipework.",
          detailPhoto: "/themes/plumber/service-detail/utility-sink.webp",
          detailPhotoAlt: "White ceramic basin with brushed brass tap",
          includedPoints:
            "Check the reported leak or fault\nExplain the repair and agree the price\nCheck the completed repair with you",
          signsPoints:
            "A tap keeps dripping after it's shut off.\nDamp appears under a sink or around a fitting.\nA fixture is loose or no longer drains as expected.",
          callCardEyebrow: "NEED A REPAIR?",
          hidden: false,
        },
        {
          icon: "boiler",
          slug: "heating",
          title: "Heating",
          photo: "/themes/plumber/services/heating/boiler-inspection.webp",
          photoAlt: "Heating engineer inspecting a domestic boiler",
          photoFocalDesktop: "50% 50%",
          photoFocalMobile: "50% 50%",
          features: "Boiler servicing\nHeating fault checks\nRadiator replacements",
          buttonLabel: "View service",
          linkUrl: "/services?service=heating",
          detailEyebrow: "SERVICES / HEATING",
          detailHeading: "Heating & boilers",
          detailIntro: "Boiler servicing, radiator replacements and heating fault checks.",
          detailPhoto: "/themes/plumber/services/heating/boiler-inspection.webp",
          detailPhotoAlt: "Heating engineer inspecting a domestic boiler",
          includedPoints:
            "Inspect the boiler, valves and controls\nExplain any fault found and agree the price\nTest heating circulation and hot water",
          signsPoints:
            "Radiators stay cold at the top or take too long to warm.\nBoiler pressure drops repeatedly.\nUnusual knocking or ticking from pipework.",
          callCardEyebrow: "NEED HEATING HELP?",
          hidden: false,
        },
        {
          icon: "bath",
          slug: "bathrooms",
          title: "Bathrooms",
          photo: "/themes/plumber/services/bathrooms/blue-bathroom.webp",
          photoAlt: "Modern blue-tiled bathroom with walk-in shower and basin",
          photoFocalDesktop: "50% 50%",
          photoFocalMobile: "50% 50%",
          features: "New taps and showers\nBathroom pipework\nPlanned refits",
          buttonLabel: "View service",
          linkUrl: "/services?service=bathrooms",
          detailEyebrow: "SERVICES / BATHROOMS",
          detailHeading: "Bathroom plumbing",
          detailIntro: "New taps, showers, basin pipework and planned bathroom refits.",
          detailPhoto: "/themes/plumber/services/bathrooms/blue-bathroom.webp",
          detailPhotoAlt: "Modern blue-tiled bathroom with walk-in shower and basin",
          includedPoints:
            "Review layout, water pressure and waste runs\nAgree the scope and schedule before starting\nFit, seal and pressure-test all new fittings",
          signsPoints:
            "Shower mixer temperature fluctuates or leaks.\nBasin or bath wastes drain slowly.\nPlanning a bathroom refresh or fixture swap.",
          callCardEyebrow: "PLANNING A BATHROOM?",
          hidden: false,
        },
        {
          icon: "burst-pipe",
          slug: "emergencies",
          title: "Emergencies",
          photo: "/themes/plumber/services/emergencies/trap-repair.webp",
          photoAlt: "Plumber repairing copper pipework and sink trap",
          photoFocalDesktop: "50% 50%",
          photoFocalMobile: "50% 50%",
          features: "Urgent leaks\nPlumbing breakdowns\nCall to check availability",
          buttonLabel: "View service",
          linkUrl: "/services?service=emergencies",
          detailEyebrow: "SERVICES / EMERGENCIES",
          detailHeading: "Emergency plumbing",
          detailIntro: "Urgent help for active leaks, burst pipes and sudden breakdowns.",
          detailPhoto: "/themes/plumber/services/emergencies/trap-repair.webp",
          detailPhotoAlt: "Plumber repairing copper pipework and sink trap",
          includedPoints:
            "Talk you through isolating the stopcock\nMake the leak safe and assess the repair\nExplain follow-up work if parts are needed",
          signsPoints:
            "Water is actively leaking through a ceiling or wall.\nA pipe joint or flexi hose has split.\nYou cannot isolate a leaking valve or cistern.",
          callCardEyebrow: "URGENT LEAK OR FAULT?",
          hidden: false,
        },
      ], 8),
    ], true),
    section("service_detail", "Service detail page", [
      text("includedHeading", "Included heading", "What's included"),
      text("signsHeading", "Signs heading", "Signs you need a repair"),
      text("callLabel", "Call button label", "Call 01632 960 214", { buttonColour: true }),
      text("callPhone", "Call phone number", "01632 960 214"),
      text("quoteLabel", "Quote button label", "Get a quote"),
      url("quoteUrl", "Quote button link", "/contact"),
      text("availabilityNote", "Availability note (hidden on live until edited)", "Same-day call-outs (demo)"),
      text("hoursNote", "Opening hours note (hidden on live until edited)", "Mon–Fri · 8 am–5 pm"),
      text("recentHeading", "Recent jobs heading", "Recent repairs"),
      list("recentItems", "Recent job cards", [
        text("title", "Title", ""),
        img("photo", "Photo", ""),
        text("photoAlt", "Photo description", ""),
        url("linkUrl", "Link target", ""),
        bool("hidden", "Hide card", false),
      ], [
        {
          title: "Kitchen mixer repair",
          photo: "/themes/plumber/service-detail/recent-repairs/mixer-repair.webp",
          photoAlt: "Plumber fitting a chrome kitchen mixer tap",
          linkUrl: "/work",
          hidden: false,
        },
        {
          title: "Radiator valve check",
          photo: "/themes/plumber/service-detail/recent-repairs/valve-repair.webp",
          photoAlt: "Plumber adjusting a brass radiator valve",
          linkUrl: "/work",
          hidden: false,
        },
        {
          title: "Utility sink pipework",
          photo: "/themes/plumber/home/hero/utility-room-callout.webp",
          photoAlt: "Plumber fitting pipework under a kitchen sink",
          linkUrl: "/work",
          hidden: false,
        },
      ], 6),
      text("adviceHeading", "Related advice heading", "Related advice"),
      list("adviceItems", "Related advice cards", [
        text("title", "Title", ""),
        img("photo", "Photo", ""),
        text("photoAlt", "Photo description", ""),
        url("linkUrl", "Link target", ""),
        bool("hidden", "Hide card", false),
      ], [
        {
          title: "Finding your stopcock",
          photo: "/themes/plumber/blog/thumbnails/stopcock-guide.webp",
          photoAlt: "Yellow lever stopcock valve on a copper pipe",
          linkUrl: "/blog",
          hidden: false,
        },
        {
          title: "Planning a bathroom refit",
          photo: "/themes/plumber/blog/thumbnails/bathroom-planning.webp",
          photoAlt: "Bathroom layout sketch with tape measure and tile samples",
          linkUrl: "/blog",
          hidden: false,
        },
        {
          title: "Looking after a shower head",
          photo: "/themes/plumber/blog/thumbnails/shower-head-care.webp",
          photoAlt: "Hands wiping a chrome shower head with a yellow cloth",
          linkUrl: "/blog",
          hidden: false,
        },
      ], 6),
    ], true),
    section("services_page", "Services page: header & emergency strip", [
      text("eyebrow", "Small label", "SERVICES"),
      text("heading", "Main heading", "Plumbing and heating services"),
      area("intro", "Introduction", "Help with home repairs, boilers, bathrooms and urgent plumbing."),
      text("buttonLabel", "Quote button label", "Get a quote", { buttonColour: true }),
      url("buttonUrl", "Quote button link", "/contact"),
      img("photo", "Optional header photo (leaves the wrench badge when blank)", "/themes/plumber/services/header/engineer-at-work.webp", {
        helpText: "Recommended: 1200×675px WebP photo under 150 KB",
      }),
      text("photoAlt", "Photo description", "Plumber adjusting a radiator valve in a living room"),
      text("photoFocalDesktop", "Photo focal point (desktop)", "50% 50%"),
      text("photoFocalMobile", "Photo focal point (mobile)", "50% 50%"),
      text("stripTitle", "Emergency strip heading", "Not sure what you need?"),
      text("stripButtonLabel", "Emergency strip call button", "Call 01632 960 214", { buttonColour: true }),
      text("stripPhone", "Emergency strip phone number", "01632 960 214"),
    ], true),
    section("why_us", "Home: why choose us", [
      text("title", "Heading", "Why choose us?"),
      area(
        "intro",
        "Introduction",
        "Speak directly to a local team. We explain what we find, agree the price before we start and tell you what to expect on the day."
      ),
      text("buttonLabel", "Primary button", "Get a quote", { buttonColour: true }),
      url("buttonUrl", "Primary button link", "/contact"),
      text("secondaryLabel", "Secondary link", "See our work"),
      url("secondaryUrl", "Secondary link target", "/work"),
      img("photo", "Section photo", "/themes/plumber/home/services/boiler-service.webp", {
        helpText: "Recommended: 1200×900px WebP photo under 150 KB",
      }),
      text("photoAlt", "Photo description", "Heating engineer servicing a domestic boiler"),
      text("photoFocalDesktop", "Photo focal point (desktop)", "50% 50%"),
      text("photoFocalMobile", "Photo focal point (mobile)", "50% 50%"),
    ], true),
    section("projects", "Home: recent projects", [
      text("title", "Heading", "Recent projects"),
      list("items", "Project cards", [
        text("title", "Project title", ""),
        img("photo", "Project photo", ""),
        text("photoAlt", "Photo description", ""),
        text("photoFocalDesktop", "Photo focal point (desktop)", "50% 50%"),
        text("photoFocalMobile", "Photo focal point (mobile)", "50% 50%"),
        url("linkUrl", "Link target", ""),
        bool("hidden", "Hide project", false),
      ], [
        {
          title: "A tidier utility room",
          photo: "/themes/plumber/home/recent-projects/oak-utility.webp",
          photoAlt: "Oak worktop utility room with neat under-counter plumbing",
          photoFocalDesktop: "50% 50%",
          photoFocalMobile: "50% 50%",
          linkUrl: "",
          hidden: false,
        },
        {
          title: "Heat for a bay window",
          photo: "/themes/plumber/home/recent-projects/window-radiator.webp",
          photoAlt: "White column radiator fitted beneath a bay window",
          photoFocalDesktop: "50% 50%",
          photoFocalMobile: "50% 50%",
          linkUrl: "",
          hidden: false,
        },
        {
          title: "A green-tiled shower room",
          photo: "/themes/plumber/home/recent-projects/green-bathroom.webp",
          photoAlt: "Green-tiled walk-in shower room and vanity basin",
          photoFocalDesktop: "50% 50%",
          photoFocalMobile: "50% 50%",
          linkUrl: "",
          hidden: false,
        },
      ], 9),
    ], true),
    section("process", "Home & Services: how we work", [
      text("title", "Heading", "How we work"),
      list("steps", "Steps", [
        text("number", "Step number", ""),
        text("title", "Step title", ""),
        area("description", "Step description", ""),
        bool("hidden", "Hide step", false),
      ], [
        {
          number: "1",
          title: "Tell us what's happening",
          description: "Describe the fault and where it is. We'll check which service fits the issue.",
          hidden: false,
        },
        {
          number: "2",
          title: "Agree the visit",
          description: "We'll confirm the appointment and explain how the work will be priced.",
          hidden: false,
        },
        {
          number: "3",
          title: "Review the work",
          description: "We'll explain what was done and flag any work that still needs attention.",
          hidden: false,
        },
      ], 6),
    ], true),
    section("faq", "Home & Services: FAQ", [
      text("title", "Heading", "Frequently asked questions"),
      list("items", "Questions", [
        text("question", "Question", ""),
        area("answer", "Answer", ""),
        bool("hidden", "Hide question", false),
      ], [
        {
          question: "Do you cover my address?",
          answer: "Enter your postcode to check the service area for planned work.",
          hidden: false,
        },
        {
          question: "Can I request an appointment online?",
          answer: "Yes, send us your details using the quick quote form below or on the Contact page and we will confirm a slot.",
          hidden: false,
        },
        {
          question: "When will I know the price?",
          answer: "We agree a fixed price or clear call-out rate before any work begins.",
          hidden: false,
        },
        {
          question: "Can I book a boiler service?",
          answer: "Yes, we service combi, system and regular boilers throughout the year.",
          hidden: false,
        },
        {
          question: "Do you handle small repairs?",
          answer: "Yes, from dripping taps and running cisterns to radiator valves and pipework leaks.",
          hidden: false,
        },
      ], 10),
    ], true),
    createLocalServiceLatestPostsSection({
      pages: ["home"],
      defaults: {
        eyebrow: "",
        title: "Latest posts",
        intro: "",
        order: "newest",
        limit: 3,
        buttonLabel: "",
      },
    }),
    section("reviews_quote", "Home: reviews & quick quote", [
      text("eyebrow", "Small label", "REVIEWS & QUOTES"),
      text("title", "Reviews heading", "What customers say"),
      text("ratingSummary", "Rating summary (hidden on live until edited)", ""),
      list("items", "Featured reviews (hidden on live until edited)", [
        area("quote", "Quote", ""),
        text("author", "Customer name", ""),
        text("location", "Town or area", ""),
        bool("claim", "Requires owner verification (hidden on live until edited)", true),
        bool("hidden", "Hide review", false),
      ], [
        {
          quote: "They found the leak and explained the repair before starting.",
          author: "Dani F.",
          location: "Brackenford",
          claim: true,
          hidden: false,
        },
        {
          quote: "The new radiator heats the room evenly. They left everything tidy.",
          author: "Rob W.",
          location: "Westfield",
          claim: true,
          hidden: false,
        },
        {
          quote: "They kept us updated when a bathroom fitting took longer to arrive.",
          author: "Maya L.",
          location: "Brook Green",
          claim: true,
          hidden: false,
        },
      ], 6),
      text("formTitle", "Quick quote heading", "Request a quick quote"),
      area("formIntro", "Quick quote intro", "Tell us what you need and where the job is."),
      text("nameLabel", "Name field label", "Name"),
      text("namePlaceholder", "Name placeholder", "Full name"),
      text("phoneLabel", "Phone field label", "Phone"),
      text("phonePlaceholder", "Phone placeholder", "Phone number"),
      text("emailLabel", "Email field label", "Email"),
      text("emailPlaceholder", "Email placeholder", "Email address"),
      text("postcodeLabel", "Postcode field label", "Postcode"),
      text("postcodePlaceholder", "Postcode placeholder", "Job postcode"),
      text("jobTypeLabel", "Job type field label", "Job type"),
      text("jobTypePlaceholder", "Job type placeholder", "Choose a service"),
      text("submitLabel", "Submit button", "Request my quote", { buttonColour: true }),
      text("sendingLabel", "Sending button label", "Sending..."),
      text(
        "validationError",
        "Missing fields message",
        "Please enter your name, phone number, email address, and postcode."
      ),
      text("submitError", "Send error message", "Your request could not be sent. Please try again."),
      text("urgentNote", "Urgent call note", "For an urgent job, call 01632 960 214."),
      text("sentHeading", "Sent confirmation heading", "Quote request sent"),
      area("sentBody", "Sent confirmation message", "Thanks — we have received your details and will be in touch soon."),
      text("previewBlockedText", "Preview notice", "This is a preview, so nothing is sent."),
    ], true),
    section("footer", "Footer", [
      text("brandName", "Business name", "Bracken Pipe & Heat"),
      area("line", "Short description", "Plumbing, heating and bathroom work for local homes."),
      text("contactLabel", "Contact heading", "GET IN TOUCH"),
      text("phone", "Phone number", "01632 960 214"),
      text("email", "Email address", "hello@brackenpipe.example"),
      text("area", "Service area", "Brackenford and nearby villages"),
      text("hours", "Opening hours", "Mon–Fri · 8 am–5 pm"),
      url("instagramUrl", "Instagram link", ""),
      text("copyright", "Copyright", "© 2026 Bracken Pipe & Heat"),
    ], false, { pages: undefined }),
  ],
};

export default theme;
