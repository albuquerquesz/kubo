/**
 * Anonymous page view counting for kubojs.dev, shared by the site (what leaves the browser) and by
 * Convex (what is accepted and stored). Only daily totals exist: nothing here reads or keeps an IP,
 * user agent, identifier, query string or exact time.
 */
export const SITE_HOST = "kubojs.dev";
export const SITE_ORIGIN = `https://${SITE_HOST}`;

/** Each day is split into this many documents so simultaneous views rarely write to the same one. */
export const PAGE_VIEW_SHARDS = 8;
/** New origin domains kept per document and day; the rest is counted as `other`. */
export const MAX_DOMAIN_ENTRIES = 100;
export const MAX_SITE_PATHS = 500;
export const MAX_REPORT_DAYS = 90;
const MAX_BODY_LENGTH = 512;
const MAX_PATH_LENGTH = 160;
const MAX_DOMAIN_LENGTH = 100;

/** `internal` is a page opened from the site itself; every other source starts a visit. */
const FIXED_SOURCES = ["direct", "internal", "other"];

/** Public sections only: account, login and API addresses never match. */
const PUBLIC_PATH = /^\/(?:(?:new|blog|docs|updates)(?:\/[a-z0-9-]+){0,4})?$/;
const DOMAIN = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,24}|xn--[a-z0-9-]{2,59})$/;
const PRIVATE_DOMAIN = /\.(?:corp|home|internal|invalid|lan|local|localhost|test)$/;

/** Google sends people back here after login, which is not a new visit. */
const OWN_HOSTS = [SITE_HOST, "accounts.google.com"];

/** Public pages that are left out of the sitemap. */
const UNLISTED_PATHS = ["/new/preview"];

export type PageView = { path: string; source: string };
export type PageViewEntry = PageView & { views: number };
export type PageViewDay = { day: string; entries: PageViewEntry[] };

type Totals = { visits: number; views: number };
export type PageViewReport = {
  days: (Totals & { day: string })[];
  pages: (Totals & { path: string })[];
  sources: { source: string; visits: number }[];
};

export function normalizePagePath(pathname: string): string | null {
  const path = pathname.toLowerCase().replace(/(.)\/+$/, "$1");
  return path.length <= MAX_PATH_LENGTH && PUBLIC_PATH.test(path) ? path : null;
}

function isPublicDomain(host: string): boolean {
  return host.length <= MAX_DOMAIN_LENGTH && DOMAIN.test(host) && !PRIVATE_DOMAIN.test(host);
}

/** `URL.canParse` is missing in browsers that still open the site, such as Safari 16. */
function parseUrl(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

/** Reduces `document.referrer` to a bare domain, so its path and query never leave the browser. */
export function sourceFromReferrer(referrer: string): string {
  if (!referrer) return "direct";

  const url = parseUrl(referrer);
  if (!url || !/^https?:$/.test(url.protocol)) return "other";

  const host = url.hostname.replace(/^www\./, "");
  if (OWN_HOSTS.includes(host)) return "internal";
  return isPublicDomain(host) ? host : "other";
}

function isSource(source: string): boolean {
  return FIXED_SOURCES.includes(source) || (isPublicDomain(source) && !OWN_HOSTS.includes(source));
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Keeps only the two known fields; `null` when the body is not a valid page view. */
export function parsePageView(body: string): PageView | null {
  if (body.length > MAX_BODY_LENGTH) return null;

  const raw = parseJson(body);
  if (typeof raw !== "object" || raw === null || !("path" in raw) || !("source" in raw))
    return null;
  if (typeof raw.path !== "string" || typeof raw.source !== "string") return null;

  const path = normalizePagePath(raw.path);
  return path && isSource(raw.source) ? { path, source: raw.source } : null;
}

export function sitePathsFromSitemap(xml: string): string[] {
  const listed = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].flatMap(([, url = ""]) => {
    return normalizePagePath(parseUrl(url)?.pathname ?? "") ?? [];
  });
  return [...new Set([...UNLISTED_PATHS, ...listed])].slice(0, MAX_SITE_PATHS);
}

/** Calendar day in São Paulo (`YYYY-MM-DD`), `offset` days away from `now`. */
export function saoPauloDay(now: number, offset = 0): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(
    now + offset * 24 * 60 * 60 * 1000,
  );
}

export function addView(entries: PageViewEntry[], view: PageView): PageViewEntry[] {
  const index = entries.findIndex(
    (entry) => entry.path === view.path && entry.source === view.source,
  );
  if (index >= 0) {
    return entries.map((entry, i) => (i === index ? { ...entry, views: entry.views + 1 } : entry));
  }

  // Fixed sources are already bounded by the number of pages; only domains can grow freely.
  const isDomain = !FIXED_SOURCES.includes(view.source);
  const domainEntries = entries.filter((entry) => !FIXED_SOURCES.includes(entry.source));
  if (isDomain && domainEntries.length >= MAX_DOMAIN_ENTRIES) {
    return addView(entries, { path: view.path, source: "other" });
  }
  return [...entries, { ...view, views: 1 }];
}

function addTotals(totals: Map<string, Totals>, key: string, { source, views }: PageViewEntry) {
  const current = totals.get(key) ?? { visits: 0, views: 0 };
  totals.set(key, {
    visits: current.visits + (source === "internal" ? 0 : views),
    views: current.views + views,
  });
}

/** Totals per day (oldest first), per page and per source (most visits first). */
export function buildPageViewReport(shards: PageViewDay[]): PageViewReport {
  const days = new Map(shards.map(({ day }) => [day, { visits: 0, views: 0 }]));
  const pages = new Map<string, Totals>();
  const sources = new Map<string, Totals>();

  for (const { day, entries } of shards) {
    for (const entry of entries) {
      addTotals(days, day, entry);
      addTotals(pages, entry.path, entry);
      addTotals(sources, entry.source, entry);
    }
  }

  return {
    days: [...days]
      .map(([day, totals]) => ({ day, ...totals }))
      .sort((a, b) => a.day.localeCompare(b.day)),
    pages: [...pages]
      .map(([path, totals]) => ({ path, ...totals }))
      .sort((a, b) => b.visits - a.visits || b.views - a.views),
    sources: [...sources]
      .map(([source, { visits }]) => ({ source, visits }))
      .filter(({ visits }) => visits > 0)
      .sort((a, b) => b.visits - a.visits),
  };
}
