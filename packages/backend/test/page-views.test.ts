import { describe, expect, setSystemTime, test } from "bun:test";

import { convexTest } from "convex-test";

import { internal } from "../convex/_generated/api";
import schema from "../convex/schema";
import {
  addView,
  MAX_DOMAIN_ENTRIES,
  MAX_SITE_PATHS,
  normalizePagePath,
  PAGE_VIEW_SHARDS,
  type PageView,
  type PageViewEntry,
  parsePageView,
  saoPauloDay,
  SITE_ORIGIN,
  sitePathsFromSitemap,
  sourceFromReferrer,
} from "../shared/page-views";

const ARTICLE = "/blog/drizzle-ou-prisma";

const modules = {
  "../convex/_generated/api.js": () => import("../convex/_generated/api.js"),
  "../convex/http.ts": () => import("../convex/http"),
  "../convex/pageViews.ts": () => import("../convex/pageViews"),
};

Object.assign(process.env, {
  BETTER_AUTH_SECRET: "test-secret-with-at-least-32-characters",
  GOOGLE_CLIENT_ID: "test",
  GOOGLE_CLIENT_SECRET: "test",
  SITE_URL: "http://localhost:3333",
  GITHUB_ACCESS_TOKEN: "test",
});

async function backend(paths = ["/", ARTICLE]) {
  const t = convexTest(schema, modules);
  await t.mutation(internal.pageViews.prepareDays, {});
  await t.mutation(internal.pageViews.saveSitePaths, { paths });
  return t;
}

describe("page view validation", () => {
  test("keeps public paths and drops anything else", () => {
    expect(normalizePagePath("/")).toBe("/");
    expect(normalizePagePath("/Blog/Drizzle-ou-Prisma/")).toBe(ARTICLE);
    const rejected = ["/api/auth/callback", "/conta/joao", "/blog/a?token=1", "/blog/joao@x.com"];
    for (const path of [...rejected, `/blog/${"a".repeat(200)}`, "blog", ""]) {
      expect(normalizePagePath(path)).toBeNull();
    }
  });

  test("reduces the referrer to a domain", () => {
    expect(sourceFromReferrer("")).toBe("direct");
    expect(sourceFromReferrer("https://www.google.com/search?q=segredo")).toBe("google.com");
    expect(sourceFromReferrer("https://kubojs.dev/blog")).toBe("internal");
    expect(sourceFromReferrer("https://accounts.google.com/")).toBe("internal");
    const others = ["http://192.168.0.10/", "http://intranet/", "https://wiki.acme.internal/", "x"];
    for (const referrer of [...others, "android-app://com.google.android.gm/"]) {
      expect(sourceFromReferrer(referrer)).toBe("other");
    }
  });

  test("accepts only the two known fields", () => {
    const body = { path: ARTICLE, source: "google.com", ip: "1.2.3.4", visitor: "abc" };
    expect(parsePageView(JSON.stringify(body))).toEqual({ path: ARTICLE, source: "google.com" });

    const invalid = [
      "",
      "not json",
      "null",
      "[]",
      JSON.stringify({ path: ARTICLE }),
      JSON.stringify({ path: 1, source: "direct" }),
      JSON.stringify({ path: ARTICLE, source: "https://google.com/search?q=x" }),
      JSON.stringify({ path: ARTICLE, source: "kubojs.dev" }),
      JSON.stringify({ path: ARTICLE, source: "direct", extra: "x".repeat(600) }),
    ];
    for (const text of invalid) expect(parsePageView(text)).toBeNull();
  });

  test("reads the public pages from the sitemap", () => {
    const xml = `<url><loc>https://kubojs.dev/</loc></url><url><loc>https://kubojs.dev${ARTICLE}</loc></url>
      <url><loc>https://kubojs.dev${ARTICLE}</loc></url><url><loc>https://kubojs.dev/admin</loc></url>`;
    expect(sitePathsFromSitemap(xml)).toEqual(["/new/preview", "/", ARTICLE]);

    const huge = Array.from({ length: 900 }, (_, i) => `<loc>https://kubojs.dev/docs/p${i}</loc>`);
    expect(sitePathsFromSitemap(huge.join(""))).toHaveLength(MAX_SITE_PATHS);
  });

  test("the day turns at midnight in São Paulo", () => {
    expect(saoPauloDay(Date.parse("2027-01-03T02:59:59Z"))).toBe("2027-01-02");
    expect(saoPauloDay(Date.parse("2027-01-03T03:00:00Z"))).toBe("2027-01-03");
    expect(saoPauloDay(Date.parse("2027-01-03T03:00:00Z"), -3)).toBe("2026-12-31");
  });

  test("folds new domains into `other` after the daily limit", () => {
    const domain = (i: number): PageView => ({ path: "/", source: `site${i}.com` });
    let entries: PageViewEntry[] = [];
    for (let i = 0; i < MAX_DOMAIN_ENTRIES + 5; i++) entries = addView(entries, domain(i));
    expect(entries).toHaveLength(MAX_DOMAIN_ENTRIES + 1);
    expect(entries.at(-1)).toEqual({ path: "/", source: "other", views: 5 });

    entries = addView(addView(entries, domain(0)), { path: "/", source: "direct" });
    expect(entries[0]?.views).toBe(2);
    expect(entries.at(-1)).toEqual({ path: "/", source: "direct", views: 1 });
  });
});

describe("page view storage", () => {
  test("adds up days, pages and sources, and separates visits from views", async () => {
    const t = await backend();
    const views = [
      { path: ARTICLE, source: "google.com" },
      { path: ARTICLE, source: "google.com" },
      { path: "/", source: "internal" },
      { path: "/", source: "direct" },
    ];
    for (const view of views) await t.mutation(internal.pageViews.record, view);

    const report = await t.query(internal.pageViews.report, { days: 1 });
    expect(report).toEqual({
      days: [{ day: saoPauloDay(Date.now()), visits: 3, views: 4 }],
      pages: [
        { path: ARTICLE, visits: 2, views: 2 },
        { path: "/", visits: 1, views: 2 },
      ],
      sources: [
        { source: "google.com", visits: 2 },
        { source: "direct", visits: 1 },
      ],
    });
  });

  test("ignores pages that do not exist", async () => {
    const t = await backend();
    await t.mutation(internal.pageViews.record, { path: "/blog/nope", source: "direct" });
    expect((await t.query(internal.pageViews.report, {})).pages).toEqual([]);
  });

  test("loses no view when many arrive together", async () => {
    const t = await backend();
    const view = { path: ARTICLE, source: "direct" };
    await Promise.all(
      Array.from({ length: 200 }, () => t.mutation(internal.pageViews.record, view)),
    );
    const report = await t.query(internal.pageViews.report, {});
    expect(report.pages).toEqual([{ path: ARTICLE, visits: 200, views: 200 }]);
  });

  test("never creates documents because of a view", async () => {
    const t = convexTest(schema, modules);
    await t.mutation(internal.pageViews.saveSitePaths, { paths: ["/"] });
    await t.mutation(internal.pageViews.record, { path: "/", source: "direct" });
    expect(await t.run((ctx) => ctx.db.query("pageViewDays").collect())).toEqual([]);
  });

  test("prepares the same days only once and reports each past day", async () => {
    setSystemTime(new Date("2027-01-02T12:00:00Z"));
    const t = await backend();
    await t.mutation(internal.pageViews.prepareDays, {});
    const docs = await t.run((ctx) => ctx.db.query("pageViewDays").collect());
    expect(docs).toHaveLength(3 * PAGE_VIEW_SHARDS);

    setSystemTime(new Date("2027-01-03T12:00:00Z"));
    await t.mutation(internal.pageViews.record, { path: "/", source: "direct" });
    const { days } = await t.query(internal.pageViews.report, { days: 7 });
    setSystemTime();
    expect(days).toEqual([
      { day: "2027-01-02", visits: 0, views: 0 },
      { day: "2027-01-03", visits: 1, views: 1 },
    ]);
  });
});

describe("page view endpoint", () => {
  const post = { method: "POST", body: JSON.stringify({ path: ARTICLE, source: "direct" }) };

  test("counts a view sent by the site and stores nothing else from the request", async () => {
    const t = await backend();
    const headers = {
      Origin: SITE_ORIGIN,
      "User-Agent": "Secret/1.0",
      "X-Forwarded-For": "1.2.3.4",
    };
    const response = await t.fetch("/page-views", { ...post, headers });
    expect(response.status).toBe(204);
    expect(response.headers.get("set-cookie")).toBeNull();

    const docs = await t.run((ctx) => ctx.db.query("pageViewDays").collect());
    const saved = docs.flatMap((doc) => doc.entries);
    expect(saved).toEqual([{ path: ARTICLE, source: "direct", views: 1 }]);
    expect(JSON.stringify(docs)).not.toMatch(/Secret|1\.2\.3\.4/);
  });

  test("refuses other sites and invalid bodies", async () => {
    const t = await backend();
    expect((await t.fetch("/page-views", post)).status).toBe(403);
    const preview = { Origin: "https://kubo-git-x.vercel.app" };
    expect((await t.fetch("/page-views", { ...post, headers: preview })).status).toBe(403);
    const headers = { Origin: SITE_ORIGIN };
    expect((await t.fetch("/page-views", { ...post, body: "{}", headers })).status).toBe(400);
  });
});
