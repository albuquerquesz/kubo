import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { availableParallelism, tmpdir } from "node:os";
import path from "node:path";

import {
  APISchema,
  AuthSchema,
  BackendSchema,
  COMMUNICATION_PROVIDER_CAPABILITIES,
  DatabaseSchema,
  FrontendSchema,
  OBSERVABILITY_PROVIDER_CAPABILITIES,
  ORMSchema,
  RuntimeSchema,
  evaluate,
  isCommunicationProvider,
  isObservabilityProvider,
  normalizeCompatibility,
  type ProjectConfig,
  type ProjectConfigDraft,
} from "@kubojs/types";

import { generate } from "../../src/generator";
import { EMBEDDED_TEMPLATES } from "../../src/templates.generated";
import type { VirtualNode } from "../../src/types";
import { findBrokenImports } from "./broken-imports";
import { toProjectConfig } from "./layout-golden";

type Candidate = {
  key: string;
  config: ProjectConfigDraft;
  interactions: string[];
  gain: number;
};
type SweepDraft = Omit<ProjectConfigDraft, "dbSetup" | "testing" | "addons" | "packageManager">;
export type GeneratedProject = { label: string; files: Map<string, string> };

/** Names each framework provides without an import. Any other name has to be declared somewhere. */
const FRAMEWORK_GLOBALS = {
  nuxt: [
    "computed defineEmits onMounted onServerPrefetch ref watchEffect",
    "$fetch defineAppConfig defineNuxtConfig defineNuxtPlugin defineNuxtRouteMiddleware",
    "definePageMeta navigateTo useNuxtApp useRequestEvent useRequestURL useRoute",
    "useRuntimeConfig useState useToast",
    // The project's own composable, which Nuxt also imports.
    "useServerUrl",
    "createError defineEventHandler getHeader getRequestURL getRouterParam readBody",
    "readRawBody setResponseStatus toWebRequest",
  ],
  // Runes, and the store the dashboard reads with the `$` prefix.
  svelte: ["$derived $effect $props $state $sessionQuery"],
  astro: ["Astro"],
};

/** What `oxlint --init` writes when the project is created, plus a search for undeclared names. */
function createOxlintConfig(config: ProjectConfig) {
  const names = Object.entries(FRAMEWORK_GLOBALS).flatMap(([framework, globals]) =>
    config.frontend.some((frontend) => frontend === framework)
      ? globals.flatMap((line) => line.split(" "))
      : [],
  );
  return JSON.stringify({
    plugins: ["typescript", "unicorn", "oxc"],
    categories: { correctness: "error" },
    rules: { "no-undef": "error" },
    env: { builtin: true, browser: true, node: true },
    overrides: [
      {
        files: ["apps/web/**"],
        globals: Object.fromEntries(names.map((name) => [name, "readonly"])),
      },
    ],
  });
}
const LINE = /,line=.*?(?=::)|:\d+:\d+(?=:)/;
const POOL_SIZE = 6000;
const BIOME = path.join(import.meta.dir, "../../node_modules/.bin/biome");
const OXLINT = path.join(import.meta.dir, "../../../../node_modules/.bin/oxlint");

/** Everything that changes which templates a project gets, and how they are filled in. */
const DIMENSIONS = {
  frontend: [
    ...FrontendSchema.options
      .filter((frontend) => frontend !== "none")
      .map((frontend) => [frontend]),
    ["next", "native-bare"] as const,
    ["tanstack-router", "native-uniwind"] as const,
    ["solid", "native-unistyles"] as const,
    [],
  ],
  backend: BackendSchema.options,
  runtime: RuntimeSchema.options,
  database: DatabaseSchema.options,
  orm: ORMSchema.options,
  api: APISchema.options,
  auth: AuthSchema.options,
  examples: [[], ["todo"], ["ai"], ["todo", "ai"]],
  payments: [[], ["stripe"], ["abacatepay"]],
  communication: [
    [],
    ...Object.keys(COMMUNICATION_PROVIDER_CAPABILITIES)
      .filter(isCommunicationProvider)
      .map((provider) => [provider]),
  ],
  observability: [
    [],
    ...Object.keys(OBSERVABILITY_PROVIDER_CAPABILITIES)
      .filter(isObservabilityProvider)
      .map((provider) => [provider]),
  ],
  deploy: ["none", "docker", "vercel", "cloudflare", "railway", "guaracloud"],
  architecture: ["standard", "feature", "layered", "clean"],
} as const;

/** The choices most templates depend on together, where a pair is not enough. */
const CORE = ["frontend", "backend", "database", "orm", "api", "auth", "examples"] as const;

type Dimension = keyof typeof DIMENSIONS;

/** mulberry32, so every run picks the same projects. */
function createRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function describeConfig(config: ProjectConfigDraft): Record<Dimension, string> {
  const list = (values?: readonly string[]) => values?.join("+") || "none";
  return {
    frontend: list(config.frontend),
    backend: config.backend ?? "none",
    runtime: config.runtime ?? "none",
    database: config.database ?? "none",
    orm: config.orm ?? "none",
    api: config.api ?? "none",
    auth: config.auth ?? "none",
    examples: list(config.examples),
    payments: list(config.payments),
    communication: list(config.communication),
    observability: list(config.observability),
    deploy: `${config.webDeploy}/${config.serverDeploy}`,
    architecture: config.architecture ?? "standard",
  };
}

/** Every pair of choices in the project, plus every trio of the core ones. */
function listInteractions(choices: Record<Dimension, string>): string[] {
  const all = Object.entries(choices).map(([key, value]) => `${key}=${value}`);
  const core = CORE.map((key) => `${key}=${choices[key]}`);
  const pairs = all.flatMap((first, index) =>
    all.slice(index + 1).map((second) => `${first}&${second}`),
  );
  const trios = core.flatMap((first, index) =>
    core
      .slice(index + 1)
      .flatMap((second, offset) =>
        core.slice(index + offset + 2).map((third) => `${first}&${second}&${third}`),
      ),
  );
  return [...pairs, ...trios];
}

function createCandidate(draft: SweepDraft) {
  const { config } = normalizeCompatibility({
    ...draft,
    dbSetup: "none",
    testing: [],
    addons: ["turborepo", "biome"],
    packageManager: "bun",
  });
  if (!evaluate(config).valid) return;
  const choices = describeConfig(config);
  const interactions = listInteractions(choices);
  return { key: JSON.stringify(choices), config, interactions, gain: interactions.length };
}

const FULL_STACK_VARIANTS = [
  { webDeploy: "cloudflare", observability: [] },
  { webDeploy: "none", observability: ["sentry"] },
] satisfies Pick<SweepDraft, "webDeploy" | "observability">[];

/**
 * Full-stack projects get their own code for reading variables, on Cloudflare and with Sentry, and
 * for creating the request context. Pairs and trios cannot promise to reach it.
 */
function listFullStackProjects(): Candidate[] {
  const drafts = FULL_STACK_VARIANTS.flatMap((variant) =>
    FrontendSchema.options.flatMap((frontend) =>
      DIMENSIONS.api.flatMap((api) =>
        DIMENSIONS.auth.map((auth) =>
          createCandidate({
            ...variant,
            frontend: [frontend],
            backend: "self",
            runtime: "none",
            database: "sqlite",
            orm: "drizzle",
            api,
            auth,
            examples: [],
            payments: [],
            communication: [],
            architecture: "standard",
            serverDeploy: "none",
          }),
        ),
      ),
    ),
  );
  return drafts.filter((candidate) => candidate !== undefined);
}

/** The required full-stack projects, then whichever covers the most interactions still unseen. */
export function pickSweepConfigs(limit: number) {
  const random = createRandom(20270102);
  const pick = <T>(values: readonly T[]) => values[Math.floor(random() * values.length)];
  const required = new Map(listFullStackProjects().map((candidate) => [candidate.key, candidate]));
  const pool = new Map(required);

  for (let index = 0; index < POOL_SIZE; index++) {
    const deploy = pick(DIMENSIONS.deploy);
    const candidate = createCandidate({
      frontend: [...(pick(DIMENSIONS.frontend) ?? [])],
      backend: pick(DIMENSIONS.backend),
      runtime: pick(DIMENSIONS.runtime),
      database: pick(DIMENSIONS.database),
      orm: pick(DIMENSIONS.orm),
      api: pick(DIMENSIONS.api),
      auth: pick(DIMENSIONS.auth),
      examples: [...(pick(DIMENSIONS.examples) ?? [])],
      payments: [...(pick(DIMENSIONS.payments) ?? [])],
      communication: [...(pick(DIMENSIONS.communication) ?? [])],
      observability: [...(pick(DIMENSIONS.observability) ?? [])],
      architecture: pick(DIMENSIONS.architecture),
      webDeploy: deploy,
      serverDeploy: deploy,
    });
    if (candidate && !pool.has(candidate.key)) pool.set(candidate.key, candidate);
  }

  const unseen = new Set([...pool.values()].flatMap(({ interactions }) => interactions));
  const total = unseen.size;
  const configs: ProjectConfig[] = [];
  const choose = (candidate: Candidate) => {
    candidate.interactions.forEach((interaction) => unseen.delete(interaction));
    candidate.gain = 0;
    configs.push(toProjectConfig(candidate.config));
  };

  required.forEach(choose);
  while (configs.length < limit && unseen.size > 0) {
    let chosen: Candidate | undefined;
    for (const candidate of pool.values()) {
      // A gain only shrinks as others are picked, so the last one counted is a ceiling.
      if (chosen && candidate.gain <= chosen.gain) continue;
      candidate.gain = candidate.interactions.filter((item) => unseen.has(item)).length;
      if (!chosen || candidate.gain > chosen.gain) chosen = candidate;
    }
    if (!chosen) break;
    choose(chosen);
  }
  return { configs, covered: total - unseen.size, total };
}

function collectFiles(node: VirtualNode, parent: string, files: Map<string, string>) {
  if (node.type === "file") {
    if (node.content !== "[Binary file]") files.set(parent, node.content);
    return;
  }
  for (const child of node.children) {
    collectFiles(child, parent ? `${parent}/${child.name}` : child.name, files);
  }
}

export async function generateProject(config: ProjectConfig): Promise<GeneratedProject> {
  const label = Object.values(describeConfig(config)).join(" | ");
  const result = await generate({ config, templates: EMBEDDED_TEMPLATES });
  if (result.isErr()) throw new Error(`${label}: ${result.error.message}`);

  const files = new Map<string, string>();
  for (const child of result.value.root.children) collectFiles(child, child.name, files);
  return { label, files };
}

async function run(command: string[], cwd: string) {
  const child = Bun.spawn(command, { cwd, stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  return { output: `${stdout}${stderr}`, exitCode };
}

async function writeProject(project: GeneratedProject, root: string) {
  await Promise.all(
    [...project.files].map(async ([file, content]) => {
      const target = path.join(root, file);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, content);
    }),
  );
}

/**
 * What `check` runs in a generated project: it formats, sorts and only then complains.
 * One fix can uncover another, and the CLI has already run it once by then.
 */
async function checkWithBiome(root: string): Promise<string[]> {
  const check = [BIOME, "check", "--write", "--diagnostic-level=error", "--reporter=github", "."];
  const first = await run(check, root);
  const { exitCode, output } = first.exitCode === 0 ? first : await run(check, root);
  return exitCode === 0 ? [] : listBiomeErrors(output);
}

async function checkWithOxlint(config: ProjectConfig, root: string): Promise<string[]> {
  await writeFile(path.join(root, ".oxlintrc.json"), createOxlintConfig(config));
  const { exitCode, output } = await run(
    [OXLINT, "--format=unix", "--no-error-on-unmatched-pattern"],
    root,
  );
  if (exitCode === 0) return [];
  const errors = output.split("\n").filter((line) => line.includes("[Error"));
  return errors.length > 0 ? errors : [output];
}

async function checkProject(config: ProjectConfig, root: string) {
  const project = await generateProject(config);
  await writeProject(project, root);
  const problems = [
    ...findBrokenImports(project.files),
    ...(await checkWithBiome(root)),
    ...(await checkWithOxlint(config, root)),
  ];
  // The same problem in another project only differs in where it was written.
  const normalized = problems.map((problem) =>
    problem.replaceAll(`${root}/`, "").replace(LINE, ""),
  );
  return { label: project.label, problems: normalized };
}

function listBiomeErrors(output: string): string[] {
  const errors = output.split("\n").filter((line) => line.startsWith("::error"));
  return errors.length > 0 ? errors : [output];
}

/** Returns each problem with one project that shows it. Nothing is installed. */
export async function sweepProjects(configs: ProjectConfig[]): Promise<Map<string, string>> {
  const root = await mkdtemp(path.join(tmpdir(), "kubo-sweep-"));
  const found = new Map<string, string>();
  const queue = configs.entries();

  const work = async () => {
    for (const [index, config] of queue) {
      const directory = path.join(root, String(index));
      await mkdir(directory);
      const { label, problems } = await checkProject(config, directory);
      for (const problem of problems) {
        if (!found.has(problem)) found.set(problem, label);
      }
      await rm(directory, { recursive: true });
    }
  };

  try {
    await Promise.all(Array.from({ length: availableParallelism() }, work));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
  return found;
}
