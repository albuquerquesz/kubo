import { describe, expect, it } from "bun:test";

import { findBrokenImports } from "./support/broken-imports";
import { pickSweepConfigs, sweepProjects } from "./support/combination-sweep";

/** Covers about nine in ten interactions. Raise it to cover them all: `SWEEP_LIMIT=1000 bun test combination-sweep`. */
const LIMIT = Number(process.env.SWEEP_LIMIT ?? 250);

describe("combinations of generated projects", () => {
  // Nothing is installed: types and builds are for the slower suites.
  it("parse, pass the linters and import only what exists", async () => {
    const { configs, covered, total } = pickSweepConfigs(LIMIT);
    expect(covered / total).toBeGreaterThan(0.85);

    const problems = await sweepProjects(configs);

    expect(Object.fromEntries(problems)).toEqual({});
  }, 600_000);
});

describe("findBrokenImports", () => {
  const files = new Map([
    ["packages/db/package.json", '{ "name": "@app/db", "exports": { ".": "./src/index.ts" } }'],
    ["packages/db/src/index.ts", 'export * from "./client";\nexport default 1;'],
    ["packages/db/src/client.ts", "export const { client } = { client: 1 };"],
  ]);
  const check = (content: string) =>
    findBrokenImports(new Map([...files, ["apps/web/src/a.ts", content]]));

  it("follows re-exports between packages", () => {
    expect(check('import db, { client } from "@app/db";')).toEqual([]);
  });

  it("reports a missing name, file or subpath", () => {
    expect(check('import { other } from "@app/db";')).toEqual([
      'apps/web/src/a.ts: "@app/db" does not export "other"',
    ]);
    expect(check('import { b } from "@/b";')).toEqual(['apps/web/src/a.ts: "@/b" does not exist']);
    expect(check('import { c } from "@app/db/c";')).toEqual([
      'apps/web/src/a.ts: "@app/db/c" does not exist',
    ]);
  });
});
