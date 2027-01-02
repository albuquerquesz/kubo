import { describe, expect, it } from "bun:test";

import type { Frontend, ProjectConfig } from "@kubojs/types";

import { generate } from "../src/generator";
import { EMBEDDED_TEMPLATES } from "../src/templates.generated";
import type { VirtualDirectory } from "../src/types";
import { dependencyVersionMap } from "../src/utils/add-deps";

const WEB_FRONTENDS: Frontend[] = [
  "tanstack-router",
  "react-router",
  "tanstack-start",
  "next",
  "nuxt",
  "svelte",
  "solid",
  "astro",
];
const JSX_FRONTENDS: Frontend[] = [
  "tanstack-router",
  "react-router",
  "tanstack-start",
  "next",
  "solid",
];
const FRONTENDS: Frontend[][] = [
  ...WEB_FRONTENDS.map((frontend) => [frontend]),
  ["native-bare"],
  ["native-uniwind"],
  ["native-unistyles"],
  ["nuxt", "native-uniwind"],
];

function collectFiles(directory: VirtualDirectory, parent = ""): Map<string, string> {
  return new Map(
    directory.children.flatMap((child): Array<[string, string]> => {
      const path = `${parent}${child.name}`;
      if (child.type === "file") return [[path, child.content]];
      return [...collectFiles(child, `${path}/`)];
    }),
  );
}

async function generateProject(options: Partial<ProjectConfig> = {}) {
  const config: ProjectConfig = {
    projectName: "checked-app",
    projectDir: "/virtual/checked-app",
    relativePath: "checked-app",
    frontend: ["tanstack-router"],
    backend: "hono",
    runtime: "bun",
    database: "sqlite",
    orm: "drizzle",
    auth: "better-auth",
    payments: [],
    observability: [],
    communication: [],
    addons: [],
    examples: ["todo"],
    testing: [],
    dbSetup: "none",
    api: "orpc",
    packageManager: "bun",
    install: false,
    git: false,
    webDeploy: "none",
    serverDeploy: "none",
    ...options,
  };
  const result = await generate({ config, templates: EMBEDDED_TEMPLATES });
  if (result.isErr()) throw result.error;
  return collectFiles(result.value.root);
}

describe("biome in generated projects", () => {
  it.each(FRONTENDS.map((frontend) => [frontend.join("+"), frontend] as const))(
    "writes a biome.json the pinned version accepts for %s",
    async (_name, frontend) => {
      const files = await generateProject({ frontend, addons: ["biome"] });
      const { linter, tailwind } = JSON.parse(files.get("biome.json") ?? "");

      // Biome 2.6 renamed the rule and rejects the old key as unknown.
      expect(linter.rules.nursery).not.toHaveProperty("useSortedClasses");
      expect(linter.rules.nursery).toHaveProperty("useTailwindSortedClasses");
      expect(tailwind).toEqual({ mergeFunctions: ["clsx", "cn"], variantFunctions: ["cva"] });
    },
  );

  it("pins the exact Biome version, since nursery rules change in minor ones", () => {
    expect(dependencyVersionMap["@biomejs/biome"]).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it.each(JSX_FRONTENDS)("gives every button of %s a type", async (frontend) => {
    const files = await generateProject({
      frontend: [frontend],
      addons: ["biome"],
      payments: ["abacatepay"],
    });
    const buttons = [...files]
      .filter(([path]) => path.endsWith(".tsx"))
      .flatMap(([path, content]) =>
        [...content.matchAll(/<button\b[\s\S]*?>\s*\n/g)].map(([tag]) => ({ path, tag })),
      );

    expect(buttons.filter(({ tag }) => !tag.includes("type="))).toEqual([]);
  });
});

describe("empty exports in generated projects", () => {
  const indexes = [
    "packages/email/src/index.ts",
    "packages/payments/src/index.ts",
    "packages/db/src/schema/index.ts",
  ];

  it("leaves no useless `export {}` next to real exports", async () => {
    const files = await generateProject({
      addons: ["oxlint"],
      communication: ["resend"],
      payments: ["stripe"],
    });

    for (const path of indexes) {
      expect(files.get(path), path).toMatch(/export \* from/);
      expect(files.get(path), path).not.toContain("export {}");
    }
  });

  it("keeps the schema a module when it has no tables", async () => {
    const files = await generateProject({ auth: "none", examples: [] });

    expect(files.get("packages/db/src/schema/index.ts")).toContain("export {}");
  });
});

describe("native oRPC client", () => {
  it("returns a Response even when Bun's types extend the global one", async () => {
    const files = await generateProject({
      frontend: ["native-uniwind"],
      backend: "elysia",
      addons: [],
    });
    const client = files.get("apps/native/utils/orpc.ts");

    expect(client).toContain('await import("expo/fetch")');
    expect(client).toContain("return response as unknown as Response;");
  });
});
