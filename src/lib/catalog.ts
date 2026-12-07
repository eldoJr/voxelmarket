/**
 * Categories and licenses, shared by server and client.
 * Keep the keys in sync with the `Category` and `License` enums in prisma/schema.prisma.
 */

export const CATEGORIES = {
  CHARACTERS: "Characters",
  ENVIRONMENT: "Environment",
  PROPS: "Props",
  VEHICLES: "Vehicles",
  NATURE: "Nature",
  ARCHITECTURE: "Architecture",
  SCIFI: "Sci-fi",
  FANTASY: "Fantasy",
} as const;
export type CategoryKey = keyof typeof CATEGORIES;
export const CATEGORY_KEYS = Object.keys(CATEGORIES) as CategoryKey[];

export const LICENSES = {
  CC0: {
    short: "CC0",
    name: "Public domain (CC0)",
    summary: "Use for anything. No credit required.",
    url: "https://creativecommons.org/publicdomain/zero/1.0/",
  },
  CC_BY: {
    short: "CC BY",
    name: "Attribution (CC BY 4.0)",
    summary: "Use for anything, including commercial work. Credit the author.",
    url: "https://creativecommons.org/licenses/by/4.0/",
  },
  CC_BY_SA: {
    short: "CC BY-SA",
    name: "Attribution-ShareAlike (CC BY-SA 4.0)",
    summary: "Credit the author and share changes under the same license.",
    url: "https://creativecommons.org/licenses/by-sa/4.0/",
  },
  CC_BY_NC: {
    short: "CC BY-NC",
    name: "Attribution-NonCommercial (CC BY-NC 4.0)",
    summary: "Credit the author. Not for commercial use.",
    url: "https://creativecommons.org/licenses/by-nc/4.0/",
  },
} as const;
export type LicenseKey = keyof typeof LICENSES;
export const LICENSE_KEYS = Object.keys(LICENSES) as LicenseKey[];

/** Lowercase, hyphenated, deduplicated tags. "Low Poly" → "low-poly". */
export function normalizeTags(raw: string[]): string[] {
  const out = new Set<string>();
  for (const t of raw) {
    const tag = t
      .toLowerCase()
      .trim()
      .replace(/[^\p{L}\p{N}\s-]/gu, "")
      .replace(/[\s_]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 24);
    if (tag) out.add(tag);
  }
  return [...out].slice(0, 10);
}

export function formatCount(n: number) {
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}
