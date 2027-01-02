import { describe, expect, it } from "bun:test";

import type { ProjectConfig } from "@kubojs/types";
import { ts } from "ts-morph";

import { generate } from "../src/generator";
import { EMBEDDED_TEMPLATES } from "../src/templates.generated";
import type { VirtualDirectory } from "../src/types";

const baseConfig: ProjectConfig = {
  projectName: "convex-app",
  projectDir: "/virtual/convex-app",
  relativePath: "convex-app",
  frontend: ["tanstack-router"],
  backend: "convex",
  runtime: "none",
  database: "none",
  orm: "none",
  auth: "none",
  payments: [],
  observability: [],
  communication: [],
  addons: [],
  examples: [],
  testing: [],
  dbSetup: "none",
  api: "none",
  packageManager: "pnpm",
  install: false,
  git: false,
  webDeploy: "none",
  serverDeploy: "none",
};

const communications = [[], ["arara"], ["resend"], ["millionsend"], ["notifique"]] satisfies Array<
  ProjectConfig["communication"]
>;
const auths = ["none", "better-auth", "clerk"] satisfies Array<ProjectConfig["auth"]>;
const examples = [[], ["todo", "ai"]] satisfies Array<ProjectConfig["examples"]>;

const stacks = communications.flatMap((communication) =>
  auths.flatMap((auth) => examples.map((example) => ({ communication, auth, examples: example }))),
);

function collectFiles(directory: VirtualDirectory, parent = ""): Array<[string, string]> {
  return directory.children.flatMap((child): Array<[string, string]> => {
    const path = `${parent}${child.name}`;
    if (child.type === "file") return [[path, child.content]];
    return collectFiles(child, `${path}/`);
  });
}

async function readBackend(config: Partial<ProjectConfig>) {
  const result = await generate({
    config: { ...baseConfig, ...config },
    templates: EMBEDDED_TEMPLATES,
  });
  if (result.isErr()) throw result.error;

  const prefix = "packages/backend/";
  return new Map(
    collectFiles(result.value.root)
      .filter(([path]) => path.startsWith(prefix))
      .map(([path, content]) => [path.slice(prefix.length), content]),
  );
}

/** `@scope/name/path` and `name/path` belong to the packages `@scope/name` and `name`. */
function getPackageName(specifier: string) {
  return specifier
    .split("/")
    .slice(0, specifier.startsWith("@") ? 2 : 1)
    .join("/");
}

// `convex dev` bundles every file of this folder, so one missing package stops the whole project.
describe("packages imported by the Convex functions", () => {
  it.each(stacks)("are installed with %j", async (stack) => {
    const files = await readBackend(stack);
    const manifest = JSON.parse(files.get("package.json") ?? "{}");
    const installed = new Set(
      Object.keys({ ...manifest.dependencies, ...manifest.devDependencies }),
    );

    const missing = [...files]
      .filter(([path]) => /\.[jt]s$/.test(path))
      .flatMap(([path, content]) =>
        ts
          .preProcessFile(content)
          .importedFiles.map(({ fileName }) => fileName)
          .filter((name) => !name.startsWith(".") && !name.startsWith("node:"))
          .map(getPackageName)
          .filter((name) => !installed.has(name))
          .map((name) => `${path}: ${name}`),
      );

    expect(missing).toEqual([]);
  });

  it("has the Arara function only when Arara is chosen", async () => {
    const plain = await readBackend({});
    const arara = await readBackend({ communication: ["arara"] });

    expect(plain.has("convex/arara.ts")).toBe(false);
    expect(arara.get("convex/arara.ts")).toContain('from "@convex-app/arara"');
  });
});
