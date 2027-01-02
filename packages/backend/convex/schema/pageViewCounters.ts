import { defineTable } from "convex/server";
import { v } from "convex/values";

/**
 * Requests handled per day and shard, kept apart from `pageViewDays` so the daily limit costs one
 * tiny read. Created ahead of time by the same cron.
 */
export const pageViewCounters = defineTable({
  day: v.string(),
  shard: v.number(),
  requests: v.number(),
}).index("by_day_and_shard", ["day", "shard"]);
