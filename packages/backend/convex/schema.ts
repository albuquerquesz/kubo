import { defineSchema } from "convex/server";

import { analyticsDailyStats } from "./schema/analyticsDailyStats";
import { analyticsEvents } from "./schema/analyticsEvents";
import { analyticsStats } from "./schema/analyticsStats";
import { layoutCodes } from "./schema/layoutCodes";
import { layoutProfiles } from "./schema/layoutProfiles";
import { newsletterSubscribers } from "./schema/newsletterSubscribers";
import { pageViewCounters } from "./schema/pageViewCounters";
import { pageViewDays } from "./schema/pageViewDays";
import { showcase } from "./schema/showcase";
import { sitePaths } from "./schema/sitePaths";
import { tweets } from "./schema/tweets";
import { videos } from "./schema/videos";

export default defineSchema({
  videos,
  tweets,
  showcase,
  analyticsEvents,
  analyticsStats,
  analyticsDailyStats,
  newsletterSubscribers,
  layoutProfiles,
  layoutCodes,
  pageViewCounters,
  pageViewDays,
  sitePaths,
});
