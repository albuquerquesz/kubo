import { cronJobs } from "convex/server";

import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval("delete stale layout codes", { hours: 1 }, internal.layoutCodes.deleteStale, {});
// Creates the next days of page view totals and picks up new pages from the sitemap.
crons.interval("prepare page views", { hours: 1 }, internal.pageViews.prepare, {});

export default crons;
