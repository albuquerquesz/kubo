import { env } from "@kubojs/env/convex";
import { v } from "convex/values";

import {
  addView,
  buildPageViewReport,
  MAX_REPORT_DAYS,
  MAX_SHARD_REQUESTS,
  PAGE_VIEW_SHARDS,
  saoPauloDay,
  sitePathsFromSitemap,
} from "../shared/page-views";
import { internal } from "./_generated/api";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";

/** Today plus the next days, so a few failed cron runs do not stop the count. */
const PREPARED_DAYS = 3;

/**
 * Adds one view to today's totals. The small counter is read first: once its shard is full, nothing
 * else is read or written. Pages outside the sitemap spend the limit too but are not stored.
 */
export const record = internalMutation({
  args: { path: v.string(), source: v.string() },
  returns: v.null(),
  handler: async (ctx, view) => {
    const day = saoPauloDay(Date.now());
    const shard = Math.floor(Math.random() * PAGE_VIEW_SHARDS);
    const counter = await ctx.db
      .query("pageViewCounters")
      .withIndex("by_day_and_shard", (q) => q.eq("day", day).eq("shard", shard))
      .unique();
    // Creating it here would store the time of this view in `_creationTime`.
    if (!counter || counter.requests >= MAX_SHARD_REQUESTS) return null;
    await ctx.db.patch("pageViewCounters", counter._id, { requests: counter.requests + 1 });

    const site = await ctx.db.query("sitePaths").first();
    if (!site?.paths.includes(view.path)) return null;

    const today = await ctx.db
      .query("pageViewDays")
      .withIndex("by_day_and_shard", (q) => q.eq("day", day).eq("shard", shard))
      .unique();
    if (!today) return null;

    await ctx.db.patch("pageViewDays", today._id, { entries: addView(today.entries, view) });
    return null;
  },
});

export const prepareDays = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const now = Date.now();
    for (let offset = 0; offset < PREPARED_DAYS; offset++) {
      const day = saoPauloDay(now, offset);
      const existing = await ctx.db
        .query("pageViewDays")
        .withIndex("by_day_and_shard", (q) => q.eq("day", day))
        .first();
      if (existing) continue;

      for (let shard = 0; shard < PAGE_VIEW_SHARDS; shard++) {
        await ctx.db.insert("pageViewDays", { day, shard, entries: [] });
        await ctx.db.insert("pageViewCounters", { day, shard, requests: 0 });
      }
    }
    return null;
  },
});

export const saveSitePaths = internalMutation({
  args: { paths: v.array(v.string()) },
  returns: v.null(),
  handler: async (ctx, { paths }) => {
    const site = await ctx.db.query("sitePaths").first();
    if (!site) {
      await ctx.db.insert("sitePaths", { paths });
      return null;
    }
    if (site.paths.join() !== paths.join()) await ctx.db.patch("sitePaths", site._id, { paths });
    return null;
  },
});

/** Runs from `crons.ts`. When the sitemap is down or empty, the last known pages keep counting. */
export const prepare = internalAction({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    await ctx.runMutation(internal.pageViews.prepareDays, {});

    const response = await fetch(new URL("/sitemap.xml", env.SITE_URL));
    if (!response.ok) throw new Error(`Sitemap answered ${response.status}`);
    const paths = sitePathsFromSitemap(await response.text());
    if (paths.length === 0) throw new Error("Sitemap lists no public page");
    await ctx.runMutation(internal.pageViews.saveSitePaths, { paths });
    return null;
  },
});

const totals = { visits: v.number(), views: v.number() };

/** Admin only: `bunx convex run --prod pageViews:report '{"days": 7}'`. */
export const report = internalQuery({
  args: { days: v.optional(v.number()) },
  returns: v.object({
    days: v.array(v.object({ day: v.string(), ...totals, capped: v.boolean() })),
    pages: v.array(v.object({ path: v.string(), ...totals })),
    sources: v.array(v.object({ source: v.string(), visits: v.number() })),
  }),
  handler: async (ctx, { days = 30 }) => {
    const window = Math.min(Math.max(Math.floor(days), 1), MAX_REPORT_DAYS);
    const now = Date.now();
    const first = saoPauloDay(now, 1 - window);
    const last = saoPauloDay(now);
    const shards = await ctx.db
      .query("pageViewDays")
      .withIndex("by_day_and_shard", (q) => q.gte("day", first).lte("day", last))
      .take(MAX_REPORT_DAYS * PAGE_VIEW_SHARDS);
    const counters = await ctx.db
      .query("pageViewCounters")
      .withIndex("by_day_and_shard", (q) => q.gte("day", first).lte("day", last))
      .take(MAX_REPORT_DAYS * PAGE_VIEW_SHARDS);
    return buildPageViewReport(shards, counters);
  },
});
