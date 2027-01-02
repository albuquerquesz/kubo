/**
 * Anonymous page view counting for kubojs.dev, shared by the site (what leaves the browser) and by
 * Convex (what is accepted and stored). Only daily totals exist: nothing here reads or keeps an IP,
 * user agent, identifier, query string or exact time.
 */
export const SITE_HOST = "kubojs.dev";
export const SITE_ORIGIN = `https://${SITE_HOST}`;

/** Each day is split into this many documents so simultaneous views rarely write to the same one. */
export const PAGE_VIEW_SHARDS = 8;
/** About 2,000 requests a day in total. A full shard ignores the rest, which bounds the cost. */
export const MAX_SHARD_REQUESTS = 250;
export const MAX_SITE_PATHS = 500;
export const MAX_REPORT_DAYS = 90;
const MAX_BODY_BYTES = 512;
const MAX_PATH_LENGTH = 160;

/** `internal` is a page opened from the site itself; every other source starts a visit. */
const FIXED_SOURCES = ["direct", "internal", "other"];

/** Public sections only: account, login and API addresses never match. */
const PUBLIC_PATH = /^\/(?:(?:new|blog|docs|updates)(?:\/[a-z0-9-]+){0,4})?$/;

/**
 * The only origins that are told apart. Each one becomes a fixed name, so a domain that could
 * identify a person or a company never leaves the browser. The first match wins.
 */
const KNOWN_SOURCES: [name: string, host: RegExp][] = [
  ["gemini", /^(?:gemini|bard)\.google\.com$/],
  ["email", /^(?:mail\.google\.com|mail\.yahoo\.com|outlook\.(?:live|office|office365)\.com)$/],
  ["google", /(?:^|\.)google\.(?:com|co|[a-z]{2})(?:\.[a-z]{2})?$/],
  ["bing", /(?:^|\.)bing\.com$/],
  ["duckduckgo", /(?:^|\.)duckduckgo\.com$/],
  ["yahoo", /(?:^|\.)search\.yahoo\.com$/],
  ["ecosia", /(?:^|\.)ecosia\.org$/],
  ["brave", /^search\.brave\.com$/],
  ["yandex", /(?:^|\.)yandex\.(?:com|ru)$/],
  ["chatgpt", /^(?:chatgpt\.com|chat\.openai\.com)$/],
  ["claude", /^claude\.ai$/],
  ["perplexity", /(?:^|\.)perplexity\.ai$/],
  ["copilot", /^copilot\.microsoft\.com$/],
  ["deepseek", /^chat\.deepseek\.com$/],
  ["grok", /^grok\.com$/],
  ["github", /^(?:gist\.)?github\.com$/],
  ["npm", /^(?:npmjs\.com|npmx\.dev)$/],
  ["devto", /^dev\.to$/],
  ["tabnews", /^tabnews\.com\.br$/],
  ["hackernews", /^news\.ycombinator\.com$/],
  ["reddit", /(?:^|\.)reddit\.com$/],
  ["stackoverflow", /(?:^|\.)stackoverflow\.com$/],
  ["medium", /^medium\.com$/],
  ["producthunt", /^producthunt\.com$/],
  ["x", /^(?:t\.co|x\.com|twitter\.com|mobile\.twitter\.com)$/],
  ["linkedin", /(?:^|\.)(?:linkedin\.com|lnkd\.in)$/],
  ["youtube", /^(?:m\.youtube\.com|youtube\.com|youtu\.be)$/],
  ["instagram", /^(?:l\.)?instagram\.com$/],
  ["facebook", /^(?:(?:l|lm|m)\.)?facebook\.com$/],
  ["threads", /^(?:l\.)?threads\.(?:com|net)$/],
  ["bluesky", /^(?:go\.)?bsky\.app$/],
  ["whatsapp", /^(?:web|l|api)\.whatsapp\.com$/],
  ["telegram", /^(?:t\.me|web\.telegram\.org)$/],
  ["discord", /^discord\.com$/],
];
const SOURCES = new Set([...FIXED_SOURCES, ...KNOWN_SOURCES.map(([name]) => name)]);

/** Google sends people back here after login, which is not a new visit. */
const OWN_HOSTS = [SITE_HOST, "accounts.google.com"];

/** Public pages that are left out of the sitemap. */
const UNLISTED_PATHS = ["/new/preview"];

export type PageView = { path: string; source: string };
export type PageViewEntry = PageView & { views: number };
export type PageViewDay = { day: string; entries: PageViewEntry[] };
export type PageViewCounter = { day: string; requests: number };

type Totals = { visits: number; views: number };
export type PageViewReport = {
  /** `capped`: part of the day reached the limit, so its real numbers may be higher. */
  days: (Totals & { day: string; capped: boolean })[];
  pages: (Totals & { path: string })[];
  sources: { source: string; visits: number }[];
};

export function normalizePagePath(pathname: string): string | null {
  const path = pathname.toLowerCase().replace(/(.)\/+$/, "$1");
  return path.length <= MAX_PATH_LENGTH && PUBLIC_PATH.test(path) ? path : null;
}

/** `URL.canParse` is missing in browsers that still open the site, such as Safari 16. */
function parseUrl(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

/** Reduces `document.referrer` to a fixed name, so the address never leaves the browser. */
export function sourceFromReferrer(referrer: string): string {
  if (!referrer) return "direct";

  const url = parseUrl(referrer);
  if (!url || !/^https?:$/.test(url.protocol)) return "other";

  const host = url.hostname.replace(/^www\./, "");
  if (OWN_HOSTS.includes(host)) return "internal";
  return KNOWN_SOURCES.find(([, pattern]) => pattern.test(host))?.[0] ?? "other";
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Body as text, or `null` as soon as it is known to be too big, with or without `Content-Length`. */
export async function readSmallBody(request: Request): Promise<string | null> {
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) return null;

  const reader = request.body?.getReader();
  if (!reader) return "";

  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
    size += chunk.value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(chunk.value, { stream: true });
  }
  return text + decoder.decode();
}

/** Keeps only the two known fields; `null` when the body is not a valid page view. */
export function parsePageView(body: string): PageView | null {
  const raw = parseJson(body);
  if (typeof raw !== "object" || raw === null || !("path" in raw) || !("source" in raw))
    return null;
  if (typeof raw.path !== "string" || typeof raw.source !== "string") return null;

  const path = normalizePagePath(raw.path);
  return path && SOURCES.has(raw.source) ? { path, source: raw.source } : null;
}

/** Empty when the sitemap lists no public page, which means it should not be trusted. */
export function sitePathsFromSitemap(xml: string): string[] {
  const listed = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].flatMap(([, url = ""]) => {
    return normalizePagePath(parseUrl(url)?.pathname ?? "") ?? [];
  });
  if (listed.length === 0) return [];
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
export function buildPageViewReport(
  shards: PageViewDay[],
  counters: PageViewCounter[],
): PageViewReport {
  const full = counters.filter(({ requests }) => requests >= MAX_SHARD_REQUESTS);
  const cappedDays = new Set(full.map(({ day }) => day));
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
      .map(([day, totals]) => ({ day, ...totals, capped: cappedDays.has(day) }))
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
