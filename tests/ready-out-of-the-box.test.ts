import test from "node:test";
import assert from "node:assert/strict";

test("plumber legacy saved demo claims and 01632 phone numbers swap cleanly on live sites", async () => {
  const { resolveContent } = await import("../themes/plumber/content");
  const legacySaved = [
    { id: "header", type: "header", emergencyPhone: "01632 960 214" },
    { id: "hero", type: "hero", callPhone: "01632 960 214" },
    { id: "footer", type: "footer", phone: "01632 960 214" },
    { id: "contact_page", type: "contact_page", phoneValue: "01632 960 214" },
    { id: "service_detail", type: "service_detail", availabilityNote: "Same-day call-outs (demo)" },
    {
      id: "trust",
      type: "trust",
      items: [
        { icon: "shield", title: "Registered engineer", subtitle: "Reg. no. 000000 (demo)", claim: true },
        { icon: "star", title: "", subtitle: "Sample rating", claim: true },
        { icon: "clock", title: "Same-day call-outs", subtitle: "Demo availability", claim: true },
        { icon: "check", title: "Fixed prices agreed first", subtitle: "Before work starts", claim: false },
      ],
    },
    {
      id: "reviews_quote",
      type: "reviews_quote",
      eyebrow: "REVIEWS & QUOTES",
      title: "What customers say",
      ratingSummary: "4.9 sample rating",
      items: [
        { quote: "They found the leak and explained the repair before starting.", author: "Dani F.", location: "Brackenford", claim: true },
      ],
    },
  ];
  const live = resolveContent(legacySaved, { isPreview: false, store: { name: "Oak Plumbing" } });
  const serialized = JSON.stringify(live);
  assert.equal(/000000\s*\(demo\)|Demo availability|Same-day call-outs|Fixed prices agreed first|Dani F\.|01632/i.test(serialized), false);
  assert.equal(live.header.emergencyPhone, "");
  assert.equal(live.hero.callPhone, "");
  assert.equal(live.footer.phone, "");
  assert.equal(live.contact_page.phoneValue, "");
  assert.equal(live.service_detail.availabilityNote, "Call to check availability");
  assert.equal(live.reviews_quote.eyebrow, "HOW WE HELP");
  assert.equal(live.reviews_quote.ratingSummary, "");
  assert.equal(live.about_page.intro, "Meet the team behind Oak Plumbing.");
  assert.deepEqual(live.about_page.team, []);
  assert.equal(/Dan Mercer|Leah Brooks|Sam Ellis|Sample team member|\(sample\)/i.test(serialized), false);
});

test("plumber: a price promise is never made for the owner, on fresh or older websites", async () => {
  const { resolveContent } = await import("../themes/plumber/content");
  const old = [
    { id: "faq", items: [{ question: "Price?", answer: "We agree a fixed price or clear call-out rate before any work begins." }, { question: "Mine", answer: "£60 call-out." }] },
    { id: "why_us", intro: "Speak directly to a local team. We explain what we find, agree the price before we start and tell you what to expect on the day." },
    { id: "about_page", values: [{ title: "Clear", text: "Agree the price before work begins." }] },
  ];
  for (const saved of [[], old]) {
    const live = resolveContent(saved, { isPreview: false, store: { name: "Oak Plumbing" } });
    assert.doesNotMatch(JSON.stringify(live), /fixed price|Agree the price before|Prices agreed/i);
  }
  assert.equal(resolveContent(old, { isPreview: false, store: {} }).faq.items[1].answer, "£60 call-out.");
});

test("painter: the sample phone number never shows live, an owner's number does", async () => {
  const { resolveContent } = await import("../themes/painter/content");
  assert.doesNotMatch(JSON.stringify(resolveContent([], { isPreview: false, store: { name: "Ash" } })), /01632/);
  const own = resolveContent([{ id: "footer", phone: "020 7946 0000" }], { isPreview: false, store: {} });
  assert.equal(own.footer.phone, "020 7946 0000");
  const { readFileSync } = await import("node:fs");
  assert.doesNotMatch(readFileSync("themes/painter/Header.tsx", "utf8"), /01632/);
});

test("the sample email never shows on a live website, with or without a contact email", async () => {
  for (const code of ["plumber", "painter", "fold"]) {
    const { resolveContent } = await import(`../themes/${code}/content`);
    for (const store of [{ name: "Oak" }, { name: "Oak", contact_email: "hi@oak.test" }]) {
      const live = JSON.stringify(resolveContent([], { isPreview: false, store }));
      assert.doesNotMatch(live, /[\w.]+@[\w-]+\.example/i, code);
      assert.equal(live.includes("hi@oak.test"), Boolean(store.contact_email), code);
    }
  }
});

test("fold: old sample ratings, reviews, figures and staff leave live websites; the owner's own stay", async () => {
  const { resolveContent, defaultContent } = await import("../themes/fold/content");
  const stats = [{ number: "6 years", label: "Open" }, { number: "840", label: "Cups a week" }, { number: "4.8", label: "Google rating" }];
  const old = [
    { id: "story", stats, statsNote: "Sample café figures" },
    { id: "about_story", stats, statsNote: "Sample café figures" },
    { id: "gallery", followLabel: "Follow @foldcafe" },
    {
      id: "reviews",
      eyebrow: "What people say · Sample reviews",
      ratingNumber: "4.8",
      ratingCount: "126 sample Google reviews",
      ratingNote: "Illustrative rating",
      items: [
        { quote: "A proper bacon roll and a coffee before the bus. Just the job.", author: "Sample guest review", rating: 5 },
        { quote: "Best toast in town.", author: "Jo", rating: 5 },
      ],
    },
    { id: "about_team", eyebrow: "Sample team", members: [{ photo: "/themes/fold/team-maya.webp", name: "Maya Patel", role: "Head barista", bio: "" }, { name: "Jo Finch", role: "Owner" }] },
    { id: "footer", note: "Sample contact details" },
  ];
  for (const saved of [[], old]) {
    const live = JSON.stringify(resolveContent(saved, { isPreview: false, store: { name: "Oak Café" } }));
    assert.doesNotMatch(live, /sample|illustrative|"4\.8"|Google rating|6 years|840|@foldcafe|bacon roll and a coffee|Maya Patel|0117 496/i);
  }
  const live = resolveContent(old, { isPreview: false, store: { name: "Oak Café" } });
  assert.deepEqual(live.story.stats, defaultContent().story.stats);
  assert.equal(live.reviews.items[1].quote, "Best toast in town.");
  assert.deepEqual(live.about_team.members.map((m: { name: string }) => m.name), ["Jo Finch"]);
  const own = resolveContent([{ id: "reviews", ratingNumber: "4.8", ratingCount: "31 Google reviews" }], { isPreview: false, store: {} });
  assert.equal(own.reviews.ratingNumber, "4.8");
});

test("portfolio: old invented clients, figures and reviews leave live websites; the owner's own stay", async () => {
  const { resolveContent, defaultContent } = await import("../themes/groundwork/content");
  const reviews = [
    { quote: "“Nina took a rough idea and made it feel like a real brand.”", by: "Founder, Low Tide" },
    { quote: "“Every decision made the work easier for us to use.”", by: "Editor, Fieldline Press" },
  ];
  const old = [
    { id: "clients", label: "Selected clients", items: [{ name: "northkind" }, { name: "FIELDLINE" }, { name: "low tide" }, { name: "SUNDOWN" }] },
    { id: "band", stats: [{ value: "8 years", label: "in design" }, { value: "30+", label: "projects" }, { value: "12", label: "industries" }] },
    { id: "reviews", eyebrow: "Reviews", title: "Kind words.", items: reviews },
  ];
  const live = resolveContent(old, { isPreview: false, store: {} });
  const demo = defaultContent();
  assert.deepEqual(live.clients.items, demo.clients.items);
  assert.equal(live.clients.label, demo.clients.label);
  assert.deepEqual(live.band.stats, demo.band.stats);
  assert.deepEqual(live.reviews.items, demo.reviews.items);
  assert.equal(live.reviews.title, demo.reviews.title);
  const own = resolveContent(
    [{ id: "reviews", eyebrow: "Reviews", title: "Kind words.", items: [reviews[0], { quote: "Lovely work", by: "Sam" }] }],
    { isPreview: false, store: {} }
  );
  assert.equal(own.reviews.title, "Kind words.");
  assert.equal(own.reviews.items[1].quote, "Lovely work");
  assert.doesNotMatch(JSON.stringify(own.reviews), /Nina/);
});
