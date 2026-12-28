export type RoseSectionRecord = Record<string, unknown>;

const str = (value: unknown) => (typeof value === "string" ? value.trim() : "");

export const hasRoseKey = (rec: RoseSectionRecord, key: string) =>
  Object.prototype.hasOwnProperty.call(rec, key);

const DEMO_SELLER = "Maia";

/** "Maia" is the demo's seller, so a real stall shows its own name until the owner types one. */
export function resolveRoseSeller(profileSec: RoseSectionRecord, isSample: boolean, stallName: string): string {
  const own = hasRoseKey(profileSec, "sellerName") ? str(profileSec.sellerName) : DEMO_SELLER;
  return (!isSample && own === DEMO_SELLER ? "" : own) || stallName;
}

export function resolveRoseChromeCopy(opts: {
  announcementSec: RoseSectionRecord;
  profileSec: RoseSectionRecord;
  isSample: boolean;
  stallName: string;
  itemCategories: string[];
  /** Says "store" once the stall has moved to a store plan. */
  say?: (label: string, typed?: unknown) => string;
}) {
  const { announcementSec, profileSec, isSample, stallName, itemCategories, say = (label: string, typed?: unknown) => (typeof typed === "string" ? typed : label) } = opts;

  const announcementText = hasRoseKey(announcementSec, "text")
    ? say("Welcome to our stall", str(announcementSec.text))
    : isSample
      ? "Occasionwear from Maia's wardrobe"
      : say("Welcome to our stall");

  const sellerName = resolveRoseSeller(profileSec, isSample, stallName);

  const categoryStripText = hasRoseKey(profileSec, "categoryStrip")
    ? str(profileSec.categoryStrip)
    : isSample
      ? "Dresses / Tailoring / Accessories"
      : "";

  const stripCategories = categoryStripText
    .split("/")
    .map((s) => s.trim())
    .filter(Boolean);

  const navCategories = stripCategories.length > 0 ? stripCategories : itemCategories;

  return { announcementText, sellerName, navCategories };
}
