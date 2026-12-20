export type RoseSectionRecord = Record<string, unknown>;

const str = (value: unknown) => (typeof value === "string" ? value.trim() : "");

export const hasRoseKey = (rec: RoseSectionRecord, key: string) =>
  Object.prototype.hasOwnProperty.call(rec, key);

export function resolveRoseChromeCopy(opts: {
  announcementSec: RoseSectionRecord;
  profileSec: RoseSectionRecord;
  isSample: boolean;
  stallName: string;
  itemCategories: string[];
}) {
  const { announcementSec, profileSec, isSample, stallName, itemCategories } = opts;

  const announcementText = hasRoseKey(announcementSec, "text")
    ? str(announcementSec.text)
    : isSample
      ? "Occasionwear from Maia's wardrobe"
      : "Welcome to our stall";

  const sellerName = hasRoseKey(profileSec, "sellerName")
    ? str(profileSec.sellerName) || stallName
    : isSample
      ? "Maia"
      : stallName;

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
