import { env } from "@kubojs/env/convex";
import { v } from "convex/values";

import {
  addView,
  buildPageViewReport,
  MAX_REPORT_DAYS,
  PAGE_VIEW_SHARDS,
  saoPauloDay,
  sitePathsFromSitemap,
} from "../shared/page-views";
import { internal } from "./_generated/api";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";

/** Today plus the next days, so a few failed cron runs do not stop the count. */
const PREPARED_DAYS = 3;

/** Adds one view to today's totals. Pages outside the sitemap are ignored. */
export const record = internalMutation({
  args: { path: v.string(), source: v.string() },
  returns: v.null(),
  handler: async (ctx, view) => {
    const site = await ctx.db.query("sitePaths").first();
    if (!site?.paths.includes(view.path)) return null;

    const shard = Math.floor(Math.random() * PAGE_VIEW_SHARDS);
    const today = await ctx.db
      .query("pageViewDays")
      .withIndex("by_day_and_shard", (q) => q.eq("day", saoPauloDay(Date.now())).eq("shard", shard))
      .unique();
    // Creating it here would store the time of this view in `_creationTime`.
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

/** Runs from `crons.ts`. When the sitemap is down, the last known pages keep counting. */
export const prepare = internalAction({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    await ctx.runMutation(internal.pageViews.prepareDays, {});

    const response = await fetch(new URL("/sitemap.xml", env.SITE_URL));
    if (!response.ok) throw new Error(`Sitemap answered ${response.status}`);
    await ctx.runMutation(internal.pageViews.saveSitePaths, {
      paths: sitePathsFromSitemap(await response.text()),
    });
    return null;
  },
});

const totals = { visits: v.number(), views: v.number() };

/** Admin only: `bunx convex run --prod pageViews:report '{"days": 7}'`. */
export const report = internalQuery({
  args: { days: v.optional(v.number()) },
  returns: v.object({
    days: v.array(v.object({ day: v.string(), ...totals })),
    pages: v.array(v.object({ path: v.string(), ...totals })),
    sources: v.array(v.object({ source: v.string(), visits: v.number() })),
  }),
  handler: async (ctx, { days = 30 }) => {
    const window = Math.min(Math.max(Math.floor(days), 1), MAX_REPORT_DAYS);
    const now = Date.now();
    const shards = await ctx.db
      .query("pageViewDays")
      .withIndex("by_day_and_shard", (q) =>
        q.gte("day", saoPauloDay(now, 1 - window)).lte("day", saoPauloDay(now)),
      )
      .take(MAX_REPORT_DAYS * PAGE_VIEW_SHARDS);
    return buildPageViewReport(shards);
  },
});
