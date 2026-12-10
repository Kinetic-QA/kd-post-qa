// Live site addresses from the Confluence page "Kinetic Digital — Brands & GEO Mapping".
// That page is the team's standard for which live site belongs to each brand and
// market, so the checker reads it when its own fixed list has no live address.
// Read-only; the page is fetched fresh (ttl 0) and parsed each time it is needed.
import { getConfluencePageText } from './confluence-client';

export const BRANDS_GEO_PAGE_ID = '281870363';

export interface ConfluenceLiveUrl { brand: string; geo: string; url: string }

// Spelling differences between the page and the rest of the checker.
// UK/COM: the page calls Genting's main site COM; tickets and our list say UK.
const GEO_ALIASES: Record<string, string[]> = { CA: ['EN-CA'], 'EN-CA': ['CA'], UK: ['COM'], COM: ['UK'] };

// The page lists brands by name and, in a second table, by code. Rows are
// "Brand / Code / GEOs" and "Brand / GEO / URL", one cell per line.
export function parseLiveUrls(pageText: string): ConfluenceLiveUrl[] {
  const lines = pageText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const codeOf = new Map<string, string>();
  for (let i = 0; i + 2 < lines.length; i++) {
    if (/^[A-Z0-9]{2,4}$/.test(lines[i + 1]) && /^[A-Z0-9][A-Z0-9 -]*(, ?[A-Z0-9][A-Z0-9 -]*)*$/.test(lines[i + 2]) && !/^https?:/.test(lines[i])) {
      codeOf.set(lines[i], lines[i + 1]);
    }
  }
  const out: ConfluenceLiveUrl[] = [];
  for (let i = 2; i < lines.length; i++) {
    if (!/^https?:\/\//.test(lines[i])) continue;
    const code = codeOf.get(lines[i - 2]);
    if (code) out.push({ brand: code, geo: lines[i - 1].toUpperCase(), url: lines[i] });
  }
  return out;
}

export function findLiveUrl(rows: ConfluenceLiveUrl[], brand: string, geo: string): string | null {
  const b = brand.trim().toUpperCase();
  const g = geo.trim().toUpperCase();
  for (const candidate of [g, ...(GEO_ALIASES[g] ?? [])]) {
    const hit = rows.find(r => r.brand === b && r.geo === candidate);
    if (hit) return hit.url;
  }
  return null;
}

// null when the page cannot be read or has no row for this brand and market.
export async function confluenceLiveUrl(brand: string, geo: string): Promise<string | null> {
  try {
    const text = await getConfluencePageText(BRANDS_GEO_PAGE_ID, 0, 100000);
    return text ? findLiveUrl(parseLiveUrls(text), brand, geo) : null;
  } catch {
    return null;
  }
}
