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
