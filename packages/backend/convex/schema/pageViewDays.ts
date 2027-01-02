import { defineTable } from "convex/server";
import { v } from "convex/values";

/**
 * Anonymous totals of one day (São Paulo time), split into shards. The cron creates the documents
 * ahead of time, so `_creationTime` never reveals when somebody opened a page.
 */
export const pageViewDays = defineTable({
  day: v.string(),
  shard: v.number(),
  entries: v.array(v.object({ path: v.string(), source: v.string(), views: v.number() })),
}).index("by_day_and_shard", ["day", "shard"]);
