import type { EditorPageType, ThemeDefinition, ThemeFieldDefinition, ThemeSectionDefinition } from "@/lib/themes/types";
import { createAnnouncementBarSection } from "@/lib/themes/sectionBuilders";

/**
 * Groundwork website theme. Defaults are the approved demo's words (fictional designer Nina Calder);
 * what an untouched live site shows instead is in ./content.ts.
 */
const IMG = "/themes/groundwork";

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

/** The editor's page tabs: which page each part lives on. Parts not listed here sit on Home. */
const PAGES: Record<string, EditorPageType[]> = {
  services: ["home", "services"],
  cta: ["home", "about", "services", "work"],
  about_page: ["about"],
  skills: ["about"],
  experience: ["about"],
  services_page: ["services"],
  process: ["services"],
  faq: ["services"],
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
  type: id === "header" || id === "footer" ? id : `groundwork_${id}`,
  label,
  supportsToggle: toggle,
  defaultEnabled: true,
  fields,
  ...extra,
});

export const theme: ThemeDefinition = {
  code: "groundwork",
  name: "Groundwork",
  version: 1,
  description: "A clean, flexible website for studios, builders, makers and local services.",
  minPlan: "Entry Website",
  // Order matters: Entry has room for two, so it gets Work and Contact. They are published with neutral wording, so the menu matches the demo.
  starterPages: ["Work", "Contact", "About", "Services"],
  publishStarterPages: true,
  websiteOnly: true,
  editorPages: [
    { key: "home", label: "Home" },
    { key: "about", label: "About" },
    { key: "services", label: "Services" },
    { key: "work", label: "Work" },
    { key: "contact", label: "Contact" },
  ],

  // What the two button settings control here (see Pill in parts.tsx: accent pills = main, dark pills = second).
  buttonLooks: {
    main: {
      fill: "accent",
      text: "accentText",
      hint: "Highlight buttons: the button in the home introduction. Leave on Auto to keep the theme's own look.",
    },
    second: {
      fill: "text",
      text: "background",
      hint: "Dark buttons: the header button and the buttons in the about, work, contact and project parts. Leave on Auto to keep the theme's own look.",
    },
  },

  editableTokens: [
    { key: "background", label: "Page Card Colour", type: "color", defaultValue: "#FFFFFF" },
    { key: "surface", label: "Soft Panel Colour", type: "color", defaultValue: "#F3F3EE" },
    { key: "text", label: "Heading Colour", type: "color", defaultValue: "#171915" },
    { key: "muted", label: "Body Text Colour", type: "color", defaultValue: "#54584F" },
    { key: "accent", label: "Accent (frame and buttons)", type: "color", defaultValue: "#D4F56C" },
    { key: "accentText", label: "Text on Accent", type: "color", defaultValue: "#141610" },
    { key: "border", label: "Line Colour", type: "color", defaultValue: "#E0E1DB" },
    { key: "headingFont", label: "Heading Font", type: "font", defaultValue: "Bricolage Grotesque" },
    { key: "bodyFont", label: "Body Font", type: "font", defaultValue: "Manrope" },
    { key: "radius", label: "Corner Radius (px)", type: "text", defaultValue: "20" },
    { key: "buttonStyle", label: "Button Style", type: "text", defaultValue: "pill" },
  ],

  editableSections: [
    createAnnouncementBarSection({ defaultEnabled: false, website: true }),
    section("header", "Header and menu", [
      text("brandName", "Name in the header", "NINA CALDER"),
      text("tagline", "Line under the name", "Independent designer"),
      text("ctaLabel", "Header button", "Start a project", { buttonColour: true }),
      url("ctaUrl", "Header button link", "/contact"),
      text("navHome", "Menu: Home", "Home"),
      text("navAbout", "Menu: About", "About"),
      text("navServices", "Menu: Services", "Services"),
      text("navWork", "Menu: Work", "Work"),
      text("navContact", "Menu: Contact", "Contact"),
      text("navBlog", "Menu: Blog", "Blog"),
      text("navBook", "Menu: Book", "Book"),
    ]),
    section("hero", "Home: introduction", [
      text("eyebrow", "Small label", "Portfolio / Leeds, UK"),
      text("firstName", "First name (large)", "NINA"),
      text("lastName", "Last name (large)", "CALDER"),
      area("intro", "Introduction", "Visual identities, packaging and digital design for people building something with a point of view."),
      text("buttonLabel", "Button", "Explore my work", { buttonColour: true }),
      url("buttonUrl", "Button link", "/work"),
      img("photo", "Portrait", `${IMG}/portrait.jpg`, { helpText: "Recommended: 960×960px, head and shoulders with space above" }),
      text("photoAlt", "Portrait description", "Portrait of Nina Calder"),
      bool("showSocials", "Show social buttons on the portrait", true),
      url("instagramUrl", "Instagram link", "", { helpText: "Empty = uses the Footer links, then the website's social links", placeholder: "Paste your Instagram link, e.g. https://instagram.com/yourname" }),
      url("linkedinUrl", "LinkedIn link", "", { helpText: "Empty = uses the Footer links, then the website's social links", placeholder: "Paste your LinkedIn link, e.g. https://linkedin.com/in/yourname" }),
      bool("showAvailability", "Show availability line", true),
      text("availability", "Availability line", "Available for new projects"),
      text("role1", "Role, first line", "Independent"),
      text("role2", "Role, second line", "brand designer."),
      text("basedIn", "Where you are based", "Based in Leeds."),
      text("reach", "Where you work", "Working with brands across the UK."),
      text("tags", "Specialities line", "Identity / Packaging / Digital"),
    ]),
    section("clients", "Home: disciplines strip", [
      text("label", "Label", "Focus areas"),
      list(
        "items",
        "Items",
        [
          text("name", "Name", ""),
          {
            key: "icon",
            label: "Mark",
            type: "select",
            defaultValue: "mountain",
            options: [
              { value: "mountain", label: "Mountain" },
              { value: "book", label: "Book" },
              { value: "waves", label: "Waves" },
              { value: "sunset", label: "Sunset" },
              { value: "none", label: "No mark" },
            ],
          } as ThemeFieldDefinition,
          img("logo", "Logo (replaces the mark and name)", "", { helpText: "Recommended: 320×80px, transparent PNG or SVG" }),
          bool("capitals", "Capital letters", false),
        ],
        [
          { name: "identity", icon: "mountain", capitals: false },
          { name: "PACKAGING", icon: "book", capitals: true },
          { name: "editorial", icon: "waves", capitals: false },
          { name: "DIGITAL", icon: "sunset", capitals: true },
        ],
        6
      ),
    ], true),
    section("about_intro", "Home: about", [
      text("eyebrow", "Label", "About"),
      text("title", "Heading, first line", "Good design starts"),
      text("titleAccent", "Heading, second line", "with a point."),
      area("text", "Text", "I’m Nina, an independent designer. I turn a clear idea into a visual identity that makes sense on a shelf, on a screen and everywhere in between."),
      text("buttonLabel", "Button", "Work with me", { buttonColour: true }),
      url("buttonUrl", "Button link", "/about"),
      img("photo", "Photo", `${IMG}/about-desk.jpg`, { helpText: "Recommended: 1200×720px" }),
      text("photoAlt", "Photo description", "Nina at her desk"),
    ], true),
    section("selected_work", "Home: selected work", [
      text("eyebrow", "Label", "Selected work"),
      text("title", "Heading", "Work in the wild."),
      {
        key: "limit",
        label: "How many to show",
        type: "select",
        defaultValue: "4",
        options: [
          { value: "4", label: "Show 4 projects" },
          { value: "8", label: "Show 8 projects" },
          { value: "all", label: "Show all projects" },
        ],
        hint: "Shows your visible projects, in the order you set in Dashboard > Projects.",
      },
      text("buttonLabel", "Button", "See all work", { buttonColour: true }),
    ], true),
    section("services", "Services (home and Services page)", [
      text("eyebrow", "Home label", "Services", { pages: ["home"] }),
      text("title", "Home heading", "Ways to work together.", { pages: ["home"] }),
      list(
        "items",
        "Services",
        [
          text("title", "Name", ""),
          area("text", "Short text (home)", "", { pages: ["home"] }),
          area("detail", "Text (Services page)", "", { pages: ["services"] }),
          text("tags", "Includes", ""),
        ],
        [
          { title: "Brand identity", text: "A visual identity you can use day to day, from the logo to the smallest detail.", detail: "Find the look and feel your brand can grow into.", tags: "Logo suite · Type and colour · Guidelines" },
          { title: "Packaging design", text: "Packaging that’s easy to spot, understand and pick up.", detail: "Take a product from idea to shelf with a practical system for every variety.", tags: "Packaging concept · Design system · Print artwork" },
          { title: "Digital design", text: "Web and campaign design with a clear story behind every page.", detail: "Bring a launch, portfolio or small website to life with clear, distinctive pages.", tags: "Art direction · Website layouts · Campaign assets" },
        ],
        6
      ),
    ], true),
    section("band", "Home: statement band", [
      text("eyebrow", "Label", "Point of view"),
      text("title", "Heading, first line", "Make the idea"),
      text("titleAccent", "Heading, second line", "impossible to miss."),
      img("photo", "Photo", `${IMG}/desk.jpg`, { helpText: "Recommended: 1536×1024px" }),
      text("photoAlt", "Photo description", "Desk with paper cut-outs"),
      bool("showStats", "Show figures", true),
      list(
        "stats",
        "Figures",
        [text("value", "Figure", ""), text("label", "What it counts", "")],
        [
          { value: "Identity", label: "brand systems" },
          { value: "Packaging", label: "print & physical" },
          { value: "Digital", label: "web & editorial" },
        ],
        3
      ),
    ], true),
    section("reviews", "Home: notes & reviews", [
      text("eyebrow", "Label", "Approach"),
      text("title", "Heading", "How I work."),
      list(
        "items",
        "Notes or reviews",
        [area("quote", "Note or quote", ""), text("by", "Label or author", "")],
        [
          { quote: "Every project starts with a clear brief, a focused direction and practical assets ready for real use.", by: "Clear direction" },
          { quote: "Identity systems, packaging and digital layouts built to stay consistent as your work grows.", by: "Practical systems" },
        ],
        4
      ),
    ], true),
    section("latest_posts", "Home: latest posts", [
      text("eyebrow", "Label", "From the blog"),
      text("title", "Heading", "Latest posts"),
      text("intro", "Short intro (optional)", "News, ideas and updates from us."),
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
    ], true),
    section("about_page", "About page", [
      text("eyebrow", "Label", "About"),
      text("title", "Heading, first line", "Hi, I’m Nina."),
      text("titleAccent", "Heading, second line", "Here’s my story."),
      area("intro", "Introduction", "I’m a designer in Leeds working across brand identity, packaging and digital design."),
      img("photo", "Photo", `${IMG}/about-story.jpg`, { helpText: "Recommended: 1080×1010px" }),
      text("photoAlt", "Photo description", "Nina reviewing printed layouts"),
      text("storyLabel", "Story label", "My story"),
      text("storyTitle", "Story heading", "Ideas made"),
      text("storyAccent", "Story heading, last words", "visible."),
      area("story1", "Story, paragraph 1", "I started out making posters for local music nights. Seeing them move from a sketchbook to the street made me want to build things people could live with, use and remember."),
      area("story2", "Story, paragraph 2", "These days I work with small teams that want a clearer visual direction. We find one idea worth keeping, then build a system around it."),
    ]),
    section("skills", "About: skills", [
      text("eyebrow", "Label", "Skills"),
      text("title", "Heading", "What I bring."),
      list(
        "items",
        "Skills",
        [text("title", "Name", ""), area("text", "Text", "")],
        [
          { title: "Visual systems", text: "Identity, type and colour systems, brand guidelines." },
          { title: "Print & packaging", text: "Print-ready artwork, labels, cartons and editorial layouts." },
          { title: "Digital design", text: "Website art direction, layouts and launch campaigns." },
        ],
        6
      ),
    ], true),
    section("experience", "About: experience", [
      text("eyebrow", "Label", "Experience"),
      text("title", "Heading", "My path so far."),
      list(
        "items",
        "Roles",
        [text("years", "Years", ""), text("title", "Role", ""), area("text", "Text", "")],
        [
          { years: "2023–Now", title: "Independent designer", text: "Brand systems and campaigns for founders and small teams." },
          { years: "2020–2023", title: "Brand designer", text: "Identity and packaging work at a small design studio." },
          { years: "2018–2020", title: "Junior designer", text: "Posters, layouts and digital artwork for cultural projects." },
        ],
        8
      ),
    ], true),
    section("services_page", "Services page: introduction", [
      text("eyebrow", "Label", "Services"),
      text("title", "Heading, first line", "Design with"),
      text("titleAccent", "Heading, second line", "a clear direction."),
      area("intro", "Introduction", "Pick a single project or bring me in to connect the brand, the packaging and the website."),
    ]),
    section("process", "Services: process", [
      text("eyebrow", "Label", "Process"),
      text("title", "Heading", "How we work."),
      list(
        "items",
        "Steps",
        [text("title", "Name", ""), area("text", "Text", "")],
        [
          { title: "Find the focus", text: "We agree on the brief, the audience and what the work needs to do." },
          { title: "Choose a direction", text: "I share design ideas and we decide which one to develop." },
          { title: "Refine and hand over", text: "We make the final adjustments and I show you how to use the files." },
        ],
        6
      ),
    ], true),
    section("faq", "Services: questions", [
      text("eyebrow", "Label", "Questions"),
      text("title", "Heading", "Before we start."),
      list(
        "items",
        "Questions",
        [text("question", "Question", ""), area("answer", "Answer", "")],
        [
          { question: "Can I book just one service?", answer: "Yes. We can start with the part that will help most." },
          { question: "What will I need to provide?", answer: "Send a short note about your project and we will say what is needed." },
          { question: "Do I get the final files?", answer: "We agree which files you receive before any work starts." },
        ],
        10
      ),
    ], true),
    section("work_page", "Work page", [
      text("eyebrow", "Label", "Work"),
      text("title", "Heading", "Selected work."),
      area("intro", "Introduction", "A closer look at the brands, packaging and campaigns I’ve designed."),
      text("filterAll", "Filter: show everything", "All work"),
      text("emptyText", "Shown when there are no projects", "Projects are on their way."),
      text("closeLabel", "Picture viewer: close button (read by screen readers)", "Close"),
      text("previousLabel", "Picture viewer: previous button (read by screen readers)", "Previous picture"),
      text("nextLabel", "Picture viewer: next button (read by screen readers)", "Next picture"),
    ]),
    section("project_page", "Project page", [
      text("eyebrow", "Label before the category", "Work"),
      text("sectionLabel", "Story label", "The project"),
      text("galleryLabel", "Gallery label", "Gallery"),
      text("galleryTitle", "Gallery heading", "The details."),
      text("nextLabel", "Next project label", "Next project"),
      text("nextButton", "Next project button", "View project", { buttonColour: true }),
    ], false, { reorderable: false, previewPage: "project" }),
    section("cta", "Contact box", [
      text("eyebrow", "Label", "Contact"),
      text("title", "Heading, first line", "Let’s make"),
      text("titleAccent", "Heading, second line", "something good."),
      text("buttonLabel", "Button", "Start a project", { buttonColour: true }),
      url("buttonUrl", "Button link", "/contact"),
    ], true),
    section("contact_page", "Contact page", [
      text("eyebrow", "Label", "Contact"),
      text("title", "Heading, first line", "Let’s talk."),
      text("titleAccent", "Heading, second line", "Tell me what’s next."),
      area("intro", "Introduction", "Tell me a little about your business, what you need and when you’d like to get started."),
      text("emailLabel", "Email label", "Email"),
      text("email", "Public email", "hello@ninacalder.example"),
      text("phoneLabel", "Phone label", "Phone"),
      text("phone", "Phone number", "0113 496 0184"),
      text("locationLabel", "Location label", "Location"),
      text("location", "Location", "Leeds, United Kingdom", { sampleContact: true }),
      img("photo", "Photo", `${IMG}/contact-desk.jpg`, { helpText: "Recommended: 1130×580px" }),
      text("photoAlt", "Photo description", "Design desk"),
      text("formTitle", "Form heading", "Project enquiry"),
      text("nameLabel", "Name field", "Your name"),
      text("emailFieldLabel", "Email field", "Email address"),
      text("needLabel", "Choice field (leave empty to hide it)", "What do you need?"),
      text("needPlaceholder", "Choice field prompt", "Choose an option"),
      list("needOptions", "Choices", [text("label", "Choice", "")], [
        { label: "Brand identity" },
        { label: "Packaging design" },
        { label: "Digital design" },
        { label: "Something else" },
      ], 8),
      text("messageLabel", "Message field", "Tell me about your project"),
      text("buttonLabel", "Send button", "Send enquiry", { buttonColour: true }),
      text("successText", "After a message is sent", "Thank you. Your message has been sent."),
    ]),
    section("footer", "Footer and social links", [
      text("line", "Line under the name", "Independent designer · Leeds, UK"),
      url("instagramUrl", "Instagram link", "", { helpText: "Empty = uses the website's social links", placeholder: "Paste your Instagram link, e.g. https://instagram.com/yourname" }),
      url("linkedinUrl", "LinkedIn link", "", { helpText: "Empty = uses the website's social links", placeholder: "Paste your LinkedIn link, e.g. https://linkedin.com/in/yourname" }),
    ]),
  ],

  brandingSpec: {
    logo: { recommendedSize: "400 × 100 px", maxWidth: 1000, maxHeight: 300, maxBytesMb: 5 },
    colorPresets: [
      { name: "Lime", background: "#FFFFFF", surface: "#F3F3EE", text: "#171915", accent: "#D4F56C", accentText: "#141610" },
      { name: "Cobalt", background: "#FFFFFF", surface: "#F3F3EE", text: "#171915", accent: "#254AF0", accentText: "#FFFFFF" },
      { name: "Terracotta", background: "#FFFFFF", surface: "#F3F3EE", text: "#171915", accent: "#D5755D", accentText: "#141610" },
      { name: "Mono", background: "#FFFFFF", surface: "#F3F3EE", text: "#171915", accent: "#191A18", accentText: "#FFFFFF" },
    ],
  },
};

export default theme;
