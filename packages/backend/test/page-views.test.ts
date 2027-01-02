import { afterEach, describe, expect, setSystemTime, spyOn, test } from "bun:test";

import { convexTest } from "convex-test";

import { internal } from "../convex/_generated/api";
import schema from "../convex/schema";
import {
  addView,
  MAX_SHARD_REQUESTS,
  MAX_SITE_PATHS,
  normalizePagePath,
  PAGE_VIEW_SHARDS,
  parsePageView,
  readSmallBody,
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

  test("reduces the referrer to a fixed name of a known site", () => {
    const known = {
      "": "direct",
      "https://www.google.com/search?q=segredo": "google",
      "https://www.google.com.br/": "google",
      "https://gemini.google.com/app/123": "gemini",
      "https://old.reddit.com/r/typescript": "reddit",
      "https://t.co/abc": "x",
      "https://chatgpt.com/": "chatgpt",
      "https://github.com/joao/projeto-secreto": "github",
      "https://www.npmjs.com/package/create-kubojs": "npm",
      "https://kubojs.dev/blog": "internal",
      "https://accounts.google.com/": "internal",
    };
    for (const [referrer, source] of Object.entries(known)) {
      expect(sourceFromReferrer(referrer)).toBe(source);
    }
  });

  test("never reveals a site that is not on the list", () => {
    const others = [
      "https://acme-corp.slack.com/archives/1",
      "https://joao-da-silva.com.br/",
      "https://joao.github.io/",
      "https://joao.medium.com/",
      "https://google.com.joao.com/",
      "https://notreddit.com/",
      "http://192.168.0.10/",
      "http://intranet/",
      "android-app://com.google.android.gm/",
      "x",
    ];
    for (const referrer of others) expect(sourceFromReferrer(referrer)).toBe("other");
  });

  test("accepts only the two known fields", () => {
    const body = { path: ARTICLE, source: "google", ip: "1.2.3.4", visitor: "abc" };
    expect(parsePageView(JSON.stringify(body))).toEqual({ path: ARTICLE, source: "google" });

    const invalid = [
      "",
      "not json",
      "null",
      "[]",
      JSON.stringify({ path: ARTICLE }),
      JSON.stringify({ path: 1, source: "direct" }),
      JSON.stringify({ path: ARTICLE, source: "https://google.com/search?q=x" }),
      JSON.stringify({ path: ARTICLE, source: "google.com" }),
      JSON.stringify({ path: ARTICLE, source: "acme-corp.slack.com" }),
      JSON.stringify({ path: ARTICLE, source: "joao-da-silva.com.br" }),
    ];
    for (const text of invalid) expect(parsePageView(text)).toBeNull();
  });

  test("reads the public pages from the sitemap", () => {
    const xml = `<url><loc>https://kubojs.dev/</loc></url><url><loc>https://kubojs.dev${ARTICLE}</loc></url>
      <url><loc>https://kubojs.dev${ARTICLE}</loc></url><url><loc>https://kubojs.dev/admin</loc></url>`;
    expect(sitePathsFromSitemap(xml)).toEqual(["/new/preview", "/", ARTICLE]);

    const huge = Array.from({ length: 900 }, (_, i) => `<loc>https://kubojs.dev/docs/p${i}</loc>`);
    expect(sitePathsFromSitemap(huge.join(""))).toHaveLength(MAX_SITE_PATHS);
    expect(sitePathsFromSitemap("<urlset></urlset>")).toEqual([]);
  });

  test("the day turns at midnight in São Paulo", () => {
    expect(saoPauloDay(Date.parse("2027-01-03T02:59:59Z"))).toBe("2027-01-02");
    expect(saoPauloDay(Date.parse("2027-01-03T03:00:00Z"))).toBe("2027-01-03");
    expect(saoPauloDay(Date.parse("2027-01-03T03:00:00Z"), -3)).toBe("2026-12-31");
  });

  test("adds to the matching page and source only", () => {
    const direct = { path: "/", source: "direct" };
    const entries = addView(addView(addView([], direct), { path: "/", source: "x" }), direct);
    expect(entries).toEqual([
      { path: "/", source: "direct", views: 2 },
      { path: "/", source: "x", views: 1 },
    ]);
  });
});

describe("page view body", () => {
  /** A body that fails the test if anybody reads past `limit` chunks of 100 bytes. */
  function streamed(
    limit: number,
    headers: HeadersInit = {},
  ): { request: Request; reads: () => number } {
    let reads = 0;
    const body = new ReadableStream<Uint8Array>(
      {
        pull(controller) {
          reads += 1;
          if (reads > limit) return controller.close();
          controller.enqueue(new Uint8Array(100).fill(97));
        },
      },
      { highWaterMark: 0 },
    );
    const request = new Request("https://convex.example/", { method: "POST", body, headers });
    return { request, reads: () => reads };
  }

  test("refuses a big declared size without reading anything", async () => {
    const { request, reads } = streamed(1000, { "Content-Length": "100000" });
    expect(await readSmallBody(request)).toBeNull();
    expect(reads()).toBe(0);
  });

  test("stops reading a big body that does not declare its size", async () => {
    const { request, reads } = streamed(1000);
    expect(await readSmallBody(request)).toBeNull();
    expect(reads()).toBeLessThan(10);
  });

  test("reads a small body in pieces", async () => {
    expect(await readSmallBody(streamed(3).request)).toBe("a".repeat(300));
    expect(await readSmallBody(new Request("https://convex.example/"))).toBe("");
  });
});

describe("page view storage", () => {
  test("adds up days, pages and sources, and separates visits from views", async () => {
    const t = await backend();
    const views = [
      { path: ARTICLE, source: "google" },
      { path: ARTICLE, source: "google" },
      { path: "/", source: "internal" },
      { path: "/", source: "direct" },
    ];
    for (const view of views) await t.mutation(internal.pageViews.record, view);

    const report = await t.query(internal.pageViews.report, { days: 1 });
    expect(report).toEqual({
      days: [{ day: saoPauloDay(Date.now()), visits: 3, views: 4, capped: false }],
      pages: [
        { path: ARTICLE, visits: 2, views: 2 },
        { path: "/", visits: 1, views: 2 },
      ],
      sources: [
        { source: "google", visits: 2 },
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

  test("stops near 2,000 requests a day, without touching the totals, and reports it", async () => {
    const t = await backend();
    const view = { path: ARTICLE, source: "direct" };
    const fill = (requests: number) =>
      t.run(async (ctx) => {
        for (const doc of await ctx.db.query("pageViewCounters").collect()) {
          await ctx.db.patch("pageViewCounters", doc._id, { requests });
        }
      });

    await fill(MAX_SHARD_REQUESTS - 1);
    await t.mutation(internal.pageViews.record, view);
    await fill(MAX_SHARD_REQUESTS);
    for (let i = 0; i < 20; i++) await t.mutation(internal.pageViews.record, view);

    const { days } = await t.query(internal.pageViews.report, { days: 1 });
    expect(days).toEqual([{ day: saoPauloDay(Date.now()), visits: 1, views: 1, capped: true }]);
    expect(PAGE_VIEW_SHARDS * MAX_SHARD_REQUESTS).toBe(2000);
  });

  test("pages that do not exist spend the same daily limit", async () => {
    const t = await backend();
    await t.mutation(internal.pageViews.record, { path: "/blog/nope", source: "direct" });
    const counters = await t.run((ctx) => ctx.db.query("pageViewCounters").collect());
    expect(counters.reduce((sum, { requests }) => sum + requests, 0)).toBe(1);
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
      { day: "2027-01-02", visits: 0, views: 0, capped: false },
      { day: "2027-01-03", visits: 1, views: 1, capped: false },
    ]);
  });
});

describe("page list refresh", () => {
  const fetchSpy = spyOn(globalThis, "fetch");
  afterEach(() => fetchSpy.mockReset());

  function sitemapAnswers(body: string, status = 200) {
    const answer = async () => new Response(body, { status });
    fetchSpy.mockImplementation(Object.assign(answer, { preconnect: fetch.preconnect }));
  }

  test.each([
    ["an empty sitemap", "<urlset></urlset>", 200],
    ["a page that is not a sitemap", "<html>ok</html>", 200],
    ["an error", "", 503],
  ])("keeps the last known pages after %s", async (_name, body, status) => {
    const t = await backend();
    sitemapAnswers(body, status);
    await expect(t.action(internal.pageViews.prepare, {})).rejects.toThrow("Sitemap");
    const site = await t.run((ctx) => ctx.db.query("sitePaths").first());
    expect(site?.paths).toEqual(["/", ARTICLE]);
  });

  test("saves a new page", async () => {
    const t = await backend();
    sitemapAnswers("<loc>https://kubojs.dev/blog/novo</loc>");
    await t.action(internal.pageViews.prepare, {});
    const site = await t.run((ctx) => ctx.db.query("sitePaths").first());
    expect(site?.paths).toEqual(["/new/preview", "/blog/novo"]);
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
    const big = { ...post, body: "x".repeat(600), headers };
    expect((await t.fetch("/page-views", big)).status).toBe(413);
  });
});
