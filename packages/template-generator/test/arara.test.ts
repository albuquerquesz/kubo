import { describe, expect, it } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { ProjectConfig } from "@kubojs/types";

import { processTemplateString } from "../src/core/template-processor";
import { EMBEDDED_TEMPLATES } from "../src/templates.generated";

const config: ProjectConfig = {
  projectName: "arara",
  projectDir: "/virtual/arara",
  relativePath: "arara",
  frontend: ["tanstack-router"],
  backend: "convex",
  runtime: "none",
  database: "none",
  orm: "none",
  auth: "none",
  payments: [],
  observability: [],
  communication: ["arara"],
  addons: [],
  examples: [],
  testing: [],
  dbSetup: "none",
  api: "none",
  packageManager: "bun",
  install: false,
  git: false,
  webDeploy: "none",
  serverDeploy: "none",
};

// Same contract as the real SDK: no key, no instance.
const sdkStub = `export class NodeSDK {
  constructor({ apiKey }) {
    if (!apiKey) throw new Error("SDKConfig.apiKey is required");
    this.key = apiKey;
  }
}`;

const probe = `
const load = await import("./client.ts").then((client) => ({ client }), (error) => ({ error }));
const use = () => {
  try { return { key: load.client.getArara().key }; } catch (error) { return { error: error.message }; }
};
console.log(JSON.stringify({ loaded: !load.error, ...(load.error ? {} : use()) }));`;

function render(template: string, backend: ProjectConfig["backend"]): string {
  const source = EMBEDDED_TEMPLATES.get(template);
  if (source === undefined) throw new Error(`${template} is not embedded`);
  return processTemplateString(source, { ...config, backend });
}

async function runClient(backend: ProjectConfig["backend"], apiKey: string): Promise<unknown> {
  const fixture = await mkdtemp(join(tmpdir(), "kubo-arara-"));
  try {
    const sdk = join(fixture, "node_modules/@ararahq/sdk");
    await mkdir(sdk, { recursive: true });
    await writeFile(join(sdk, "package.json"), '{"type":"module","main":"index.js"}');
    await writeFile(join(sdk, "index.js"), sdkStub);
    await writeFile(
      join(fixture, "client.ts"),
      render("packages/arara/src/lib/client.ts.hbs", backend),
    );
    await writeFile(join(fixture, "probe.mjs"), probe);
    const child = Bun.spawn([process.execPath, join(fixture, "probe.mjs")], {
      env: { ...process.env, ARARA_API_KEY: apiKey },
      stdout: "pipe",
    });
    return JSON.parse(await new Response(child.stdout).text());
  } finally {
    await rm(fixture, { recursive: true, force: true });
  }
}

describe("generated AraraHQ client", () => {
  // Convex loads every module on push, so a client built at import time blocks a new project.
  for (const backend of ["convex", "hono"] as const) {
    it(`loads without ARARA_API_KEY on ${backend} and fails only when used`, async () => {
      expect(await runClient(backend, "")).toEqual({
        loaded: true,
        error: expect.stringContaining("ARARA_API_KEY is not set"),
      });
      expect(await runClient(backend, "ara_live_test")).toEqual({
        loaded: true,
        key: "ara_live_test",
      });
    });
  }

  it("reads a message through an endpoint the installed SDK can call", () => {
    const action = render("backend/convex/packages/backend/convex/arara.ts.hbs", "convex");
    expect(action).not.toContain("messages.get(");
    expect(action).toContain("arara.api.get(`/v1/messages/");
  });

  it("type-checks the Convex functions", () => {
    const manifest = render("backend/convex/packages/backend/package.json.hbs", "convex");
    expect(JSON.parse(manifest).scripts["check-types"]).toBe("tsc --noEmit -p convex");
  });
});
