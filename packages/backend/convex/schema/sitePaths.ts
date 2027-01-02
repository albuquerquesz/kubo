import { defineTable } from "convex/server";
import { v } from "convex/values";

/** Single document with the public pages of the site, refreshed from its sitemap. */
export const sitePaths = defineTable({ paths: v.array(v.string()) });
