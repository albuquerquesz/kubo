/**
 * Package.json configuration post-processor
 * Updates package names, scripts, and workspaces after template generation
 */

import {
  expandLayoutConfig,
  getLayoutDirGlob,
  hasNativeFrontend,
  hasWebFrontend,
  type ProjectConfig,
} from "@kubojs/types";

import type { VirtualFileSystem } from "../core/virtual-fs";
import {
  appDir,
  appFile,
  getCatalogPackagePaths,
  getWorkspaceGlobs,
  pkgFile,
  scopedName,
} from "../layout-paths";
import { dependencyVersionMap } from "../utils/add-deps";
import { getDbScriptSupport } from "../utils/db-scripts";

type PackageJson = {
  name?: string;
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  overrides?: Record<string, string>;
  workspaces?: string[] | { packages?: string[]; catalog?: Record<string, string> };
  packageManager?: string;
  [key: string]: unknown;
};

type PackageManagerConfig = {
  dev: string;
  build: string;
  checkTypes: string;
  filter: (workspace: string, script: string) => string;
};

type DesktopWebScript = "build" | "dev" | "generate";
type WorkspacesConfig = NonNullable<PackageJson["workspaces"]>;

const VITE_PLUS_VERSION = dependencyVersionMap["vite-plus"];

/**
 * Update all package.json files with proper names, scripts, and workspaces
 */
export function processPackageConfigs(vfs: VirtualFileSystem, config: ProjectConfig): void {
  updateRootPackageJson(vfs, config);
  updateConfigPackageJson(vfs, config);
  updateEnvPackageJson(vfs, config);
  updatePaymentsPackageJson(vfs, config);
  updateEmailPackageJson(vfs, config);
  updateNotifiquePackageJson(vfs, config);
  updateAraraPackageJson(vfs, config);
  updateUiPackageJson(vfs, config);
  updateInfraPackageJson(vfs, config);
  updateDesktopPackageJson(vfs, config);
  renameDevScriptsForAlchemy(vfs, config);
  updateVitePlusPackageScripts(vfs, config);

  if (config.backend === "convex") {
    updateConvexPackageJson(vfs, config);
  } else if (config.backend !== "none") {
    updateDbPackageJson(vfs, config);
    updateAuthPackageJson(vfs, config);
    updateApiPackageJson(vfs, config);
  }
}

function updateRootPackageJson(vfs: VirtualFileSystem, config: ProjectConfig): void {
  const pkgJson = vfs.readJson<PackageJson>("package.json");
  if (!pkgJson) return;

  pkgJson.name = config.projectName;
  pkgJson.scripts = pkgJson.scripts || {};

  const existingWorkspaces = pkgJson.workspaces;
  const workspaces = getWorkspacePackages(existingWorkspaces);

  const scripts = pkgJson.scripts;
  const { packageManager, backend, database, orm, dbSetup, addons, frontend } = config;
  const hasWebApp = hasWebFrontend(frontend);
  const hasNativeApp = hasNativeFrontend(frontend);

  const backendPackageName = backend === "convex" ? scopedName(config, "backend") : "server";
  const dbPackageName = scopedName(config, "db");
  const hasTurborepo = addons.includes("turborepo");
  const hasVitePlus = addons.includes("vite-plus");
  const hasVitePlusNativeHooks =
    hasVitePlus && !addons.includes("husky") && !addons.includes("lefthook");

  const dbSupport = getDbScriptSupport(config);
  const needsDbScripts = dbSupport.hasDbScripts;
  const isD1Alchemy = dbSupport.isD1Alchemy;

  const pmConfig = getPackageManagerConfig(packageManager, { hasTurborepo, hasVitePlus });

  scripts.dev = pmConfig.dev;
  scripts.build = pmConfig.build;
  scripts["check-types"] = pmConfig.checkTypes;

  if (hasVitePlus) {
    scripts.check = "vp check && vp run -r check-types";
    scripts.lint = "vp lint";
    scripts.format = "vp fmt";
    scripts.staged = "vp staged";

    if (hasVitePlusNativeHooks) {
      scripts["hooks:setup"] = "vp config";
    } else {
      delete scripts["hooks:setup"];
    }
  }

  if (hasNativeApp) {
    scripts["dev:native"] = pmConfig.filter("native", "dev");
  }

  if (hasWebApp) {
    scripts["dev:web"] = pmConfig.filter("web", "dev");
  }

  if (addons.includes("electrobun")) {
    // Root `dev` stays the standard aggregate; the desktop has no `dev` script so
    // it's skipped. Root `build` runs the non-desktop workspaces, then the desktop
    // (which self-builds its web app, mirroring `vite build && electrobun build`) —
    // serialized so PMs without topological ordering don't run two web builds at once.
    scripts.build = getElectrobunRootBuildCommand(vfs, config, {
      hasTurborepo,
      hasVitePlus,
    });
    scripts["dev:desktop"] = pmConfig.filter("desktop", "dev:hmr");
    scripts["build:desktop"] = pmConfig.filter("desktop", "build:stable");
    scripts["build:desktop:canary"] = pmConfig.filter("desktop", "build:canary");
  }

  if (addons.includes("opentui")) {
    scripts["dev:tui"] = pmConfig.filter("tui", "dev");
  }

  if (backend !== "self" && backend !== "none") {
    scripts["dev:server"] = pmConfig.filter(backendPackageName, "dev");
  }

  if (backend === "convex") {
    scripts["dev:setup"] = pmConfig.filter(backendPackageName, "dev:setup");
  }

  if (needsDbScripts) {
    if (dbSupport.hasDbPush) {
      scripts["db:push"] = pmConfig.filter(dbPackageName, "db:push");
    }

    if (!isD1Alchemy) {
      scripts["db:studio"] = pmConfig.filter(dbPackageName, "db:studio");
    }

    if (orm === "prisma") {
      scripts["db:generate"] = pmConfig.filter(dbPackageName, "db:generate");
      scripts["db:migrate"] = pmConfig.filter(dbPackageName, "db:migrate");
    } else if (orm === "drizzle") {
      scripts["db:generate"] = pmConfig.filter(dbPackageName, "db:generate");
      if (!isD1Alchemy) {
        scripts["db:migrate"] = pmConfig.filter(dbPackageName, "db:migrate");
      }
    }
  }

  // Turso CLI local replica only when user chose Turso setup (not plain sqlite file:)
  if (database === "sqlite" && dbSetup === "turso") {
    scripts["db:local"] = pmConfig.filter(dbPackageName, "db:local");
  }

  const hasDockerDeployScripts = config.webDeploy === "docker" || config.serverDeploy === "docker";
  if (dbSetup === "docker") {
    if (hasDockerDeployScripts) {
      // The database service lives in the root docker-compose.yml; scope the
      // dev scripts to just that service so they don't touch web/server.
      scripts["db:start"] = `docker compose up -d ${database}`;
      scripts["db:watch"] = `docker compose up ${database}`;
      scripts["db:stop"] = `docker compose stop ${database}`;
      scripts["db:down"] = `docker compose down ${database}`;
    } else {
      scripts["db:start"] = pmConfig.filter(dbPackageName, "db:start");
      scripts["db:watch"] = pmConfig.filter(dbPackageName, "db:watch");
      scripts["db:stop"] = pmConfig.filter(dbPackageName, "db:stop");
      scripts["db:down"] = pmConfig.filter(dbPackageName, "db:down");
    }
  }

  const infraPackageName = scopedName(config, "infra");
  const hasCloudflareDeploy =
    config.webDeploy === "cloudflare" || config.serverDeploy === "cloudflare";
  const hasVercelDeploy = config.webDeploy === "vercel" || config.serverDeploy === "vercel";
  const hasRailwayDeploy = config.webDeploy === "railway" || config.serverDeploy === "railway";
  const hasGuaraCloudDeploy =
    config.webDeploy === "guaracloud" || config.serverDeploy === "guaracloud";
  // When web and server deploy to different targets, deploy scripts are named
  // by target (deploy:web / deploy:server); otherwise plain deploy.
  const hasSplitDeployTargets =
    config.webDeploy !== "none" &&
    config.serverDeploy !== "none" &&
    config.webDeploy !== config.serverDeploy;
  if (hasCloudflareDeploy) {
    const cfDeployScript = hasSplitDeployTargets
      ? config.webDeploy === "cloudflare"
        ? "deploy:web"
        : "deploy:server"
      : "deploy";
    scripts[cfDeployScript] = pmConfig.filter(infraPackageName, "deploy");
    scripts.destroy = pmConfig.filter(infraPackageName, "destroy");
  }

  if (hasVercelDeploy) {
    const vercelTarget = config.webDeploy === "vercel" ? "web" : "server";
    const vercelDeploy = hasSplitDeployTargets ? `deploy:${vercelTarget}` : "deploy";
    scripts["deploy:setup"] = "vercel link";
    scripts["dev:vercel"] = "vercel dev -L";
    scripts["env:preview"] = "tsx scripts/sync-vercel-env.ts preview";
    scripts["env:production"] = "tsx scripts/sync-vercel-env.ts production";
    scripts[vercelDeploy] = "vercel deploy";
    scripts[`${vercelDeploy}:prod`] = "vercel deploy --prod";
    scripts["deploy:check"] = "vercel deploy --dry";
  }

  if (hasRailwayDeploy) {
    scripts["railway:login"] = "railway login";
    const usesTargetScopedRailwayScripts =
      hasSplitDeployTargets ||
      (config.webDeploy === "railway" && config.serverDeploy === "railway");

    if (config.webDeploy === "railway") {
      const deployScript = usesTargetScopedRailwayScripts ? "deploy:web" : "deploy";
      scripts[deployScript] = "cd apps/web && railway up";
    }

    if (config.serverDeploy === "railway") {
      const deployScript = usesTargetScopedRailwayScripts ? "deploy:server" : "deploy";
      scripts[deployScript] = "cd apps/server && railway up";
    }
  }

  if (hasGuaraCloudDeploy) {
    scripts["deploy:login"] = "guara login";
    const usesTargetScopedGuaraScripts =
      hasSplitDeployTargets ||
      (config.webDeploy === "guaracloud" && config.serverDeploy === "guaracloud");

    if (config.webDeploy === "guaracloud") {
      const deployScript = usesTargetScopedGuaraScripts ? "deploy:web" : "deploy";
      const linkScript = usesTargetScopedGuaraScripts ? "deploy:web:link" : "deploy:link";
      const logsScript = usesTargetScopedGuaraScripts ? "deploy:web:logs" : "deploy:logs";
      const buildLogsScript = usesTargetScopedGuaraScripts
        ? "deploy:web:build-logs"
        : "deploy:build-logs";
      const rollbackScript = usesTargetScopedGuaraScripts ? "rollback:web" : "rollback";

      scripts[linkScript] = "cd apps/web && guara link";
      scripts[deployScript] = "cd apps/web && guara deploy";
      scripts[logsScript] = "cd apps/web && guara logs";
      scripts[buildLogsScript] = "cd apps/web && guara build-logs";
      scripts[rollbackScript] = "cd apps/web && guara rollback";
    }

    if (config.serverDeploy === "guaracloud") {
      const deployScript = usesTargetScopedGuaraScripts ? "deploy:server" : "deploy";
      const linkScript = usesTargetScopedGuaraScripts ? "deploy:server:link" : "deploy:link";
      const logsScript = usesTargetScopedGuaraScripts ? "deploy:server:logs" : "deploy:logs";
      const buildLogsScript = usesTargetScopedGuaraScripts
        ? "deploy:server:build-logs"
        : "deploy:build-logs";
      const rollbackScript = usesTargetScopedGuaraScripts ? "rollback:server" : "rollback";

      scripts[linkScript] = "cd apps/server && guara link";
      scripts[deployScript] = "cd apps/server && guara deploy";
      scripts[logsScript] = "cd apps/server && guara logs";
      scripts[buildLogsScript] = "cd apps/server && guara build-logs";
      scripts[rollbackScript] = "cd apps/server && guara rollback";
    }
  }

  if (config.webDeploy === "docker" || config.serverDeploy === "docker") {
    scripts["docker:build"] = "docker compose build";
    scripts["docker:up"] = "docker compose up -d --build";
    scripts["docker:down"] = "docker compose down";
    scripts["docker:logs"] = "docker compose logs -f";
  }

  // Corepack and Turbo require `name@x.y.z` (semver). Never write `@latest`.
  // The CLI pins the real installed version after scaffolding. When reprocessing
  // during `add`, preserve an existing valid pin instead of clobbering it.
  if (
    typeof pkgJson.packageManager === "string" &&
    !isValidPackageManagerField(pkgJson.packageManager)
  ) {
    delete pkgJson.packageManager;
  }

  if (config.api === "orpc" && config.frontend.includes("nuxt")) {
    pkgJson.overrides = {
      ...pkgJson.overrides,
      "@vue/devtools-api": "^8.0.7",
    };
  }

  if (hasVitePlus) {
    pkgJson.overrides = {
      ...pkgJson.overrides,
      // vite-plus 0.2+ bundles vitest directly; @voidzero-dev/vite-plus-test is discontinued
      vite: `npm:@voidzero-dev/vite-plus-core@${VITE_PLUS_VERSION}`,
    };
  }

  const { dirs } = expandLayoutConfig(config.layout);
  const appsGlob = getLayoutDirGlob(dirs.apps);
  const packagesGlob = getLayoutDirGlob(dirs.packages);
  const addWorkspace = (glob: string) => {
    if (!workspaces.includes(glob)) workspaces.push(glob);
  };

  if (backend === "convex") {
    addWorkspace(packagesGlob);
    if (config.frontend.length > 0) addWorkspace(appsGlob);
  } else {
    addWorkspace(appsGlob);
    addWorkspace(packagesGlob);
  }
  // Apps/packages moved outside the convention dirs get an exact entry.
  for (const glob of getWorkspaceGlobs(config)) {
    if (glob !== appsGlob && glob !== packagesGlob && vfs.exists(`${glob}/package.json`)) {
      addWorkspace(glob);
    }
  }

  pkgJson.workspaces = getUpdatedWorkspaces(existingWorkspaces, workspaces);
  vfs.writeJson("package.json", pkgJson);
}

function getWorkspacePackages(workspaces: PackageJson["workspaces"]): string[] {
  if (Array.isArray(workspaces)) {
    return workspaces;
  }

  if (workspaces && typeof workspaces === "object" && workspaces.packages) {
    return workspaces.packages;
  }

  return [];
}

/**
 * Corepack/Turbo accept packageManager fields like `bun@1.3.10` (semver, optional
 * pre-release/build metadata). Reject placeholders such as `bun@latest`.
 */
function isValidPackageManagerField(value: string): boolean {
  return /^(bun|npm|pnpm|yarn)@\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(value);
}

function getUpdatedWorkspaces(
  existingWorkspaces: PackageJson["workspaces"],
  packages: string[],
): WorkspacesConfig {
  if (
    existingWorkspaces &&
    !Array.isArray(existingWorkspaces) &&
    typeof existingWorkspaces === "object" &&
    existingWorkspaces.catalog
  ) {
    return {
      ...existingWorkspaces,
      packages,
    };
  }

  return packages;
}

function getPackageManagerConfig(
  packageManager: ProjectConfig["packageManager"],
  options: { hasTurborepo: boolean; hasVitePlus: boolean },
): PackageManagerConfig {
  if (options.hasTurborepo) {
    return {
      dev: "turbo run dev",
      build: "turbo run build",
      checkTypes: "turbo run check-types",
      filter: (workspace, script) => `turbo run ${script} -F ${workspace}`,
    };
  }

  if (options.hasVitePlus) {
    return {
      dev: "vp run -r dev",
      build: "vp run -r build",
      checkTypes: "vp run -r check-types",
      filter: (workspace, script) => `vp run --filter ${workspace} ${script}`,
    };
  }

  switch (packageManager) {
    case "pnpm":
      return {
        dev: "pnpm -r dev",
        build: "pnpm -r build",
        checkTypes: "pnpm -r check-types",
        // `pnpm deploy` is a pnpm command, so the script needs `run`.
        filter: (workspace, script) => `pnpm --filter ${workspace} run ${script}`,
      };
    case "npm":
      return {
        // --if-present so workspaces without the script (e.g. the desktop shell
        // has no `dev`) are skipped instead of erroring "Missing script".
        dev: "npm run dev --workspaces --if-present",
        build: "npm run build --workspaces --if-present",
        checkTypes: "npm run check-types --workspaces --if-present",
        filter: (workspace, script) => `npm run ${script} --workspace ${workspace}`,
      };
    case "bun":
    default:
      return {
        dev: "bun run --filter '*' dev",
        build: "bun run --filter '*' build",
        checkTypes: "bun run --filter '*' check-types",
        filter: (workspace, script) => `bun run --filter ${workspace} ${script}`,
      };
  }
}

function getElectrobunRootBuildCommand(
  vfs: VirtualFileSystem,
  config: ProjectConfig,
  options: { hasTurborepo: boolean; hasVitePlus: boolean },
): string {
  if (options.hasTurborepo) {
    return "turbo run build --filter='!desktop' && turbo run build -F desktop";
  }

  if (options.hasVitePlus) {
    return "vp run -r build --filter '!desktop' && vp run --filter desktop build";
  }

  const desktopDir = appDir(config, "desktop");
  switch (config.packageManager) {
    case "npm":
      return [
        ...getWorkspacePackagePathsWithScript(vfs, "build", config)
          .filter((workspacePath) => workspacePath !== desktopDir)
          .map((workspacePath) => `npm run build --workspace ${workspacePath} --if-present`),
        `npm run build --workspace ${desktopDir}`,
      ].join(" && ");
    case "pnpm":
      return "pnpm -r --filter '!desktop' build && pnpm --filter desktop build";
    case "bun":
    default:
      return "bun run --filter '!desktop' build && bun run --filter desktop build";
  }
}

/** True when `workspacePath` is an app or package folder of the layout. */
function isLayoutWorkspacePath(workspacePath: string, config: ProjectConfig): boolean {
  const { dirs } = expandLayoutConfig(config.layout);
  if (getCatalogPackagePaths(config).includes(workspacePath) && workspacePath !== ".") return true;
  return [dirs.apps, dirs.packages].some(
    (dir) => dir !== "." && workspacePath.startsWith(`${dir}/`),
  );
}

function getWorkspacePackagePathsWithScript(
  vfs: VirtualFileSystem,
  scriptName: string,
  config: ProjectConfig,
): string[] {
  const packagesDir = expandLayoutConfig(config.layout).dirs.packages;
  const desktopDir = appDir(config, "desktop");
  const webDir = appDir(config, "web");
  // Packages first, then apps, then web, with desktop last (it builds web itself).
  const group = (workspacePath: string) => {
    if (workspacePath === desktopDir) return 3;
    if (packagesDir !== "." && workspacePath.startsWith(`${packagesDir}/`)) return 0;
    if (workspacePath === webDir) return 2;
    return 1;
  };

  return vfs
    .getAllFiles()
    .filter((filePath) => filePath.endsWith("/package.json"))
    .map((filePath) => filePath.slice(0, -"/package.json".length))
    .filter((workspacePath) => isLayoutWorkspacePath(workspacePath, config))
    .filter((workspacePath) => {
      const pkgJson = vfs.readJson<PackageJson>(`${workspacePath}/package.json`);
      return Boolean(pkgJson?.scripts?.[scriptName]);
    })
    .sort((a, b) => group(a) - group(b) || a.localeCompare(b));
}

function updateDesktopPackageJson(vfs: VirtualFileSystem, config: ProjectConfig): void {
  const pkgJson = vfs.readJson<PackageJson>(appFile(config, "desktop", "package.json"));
  if (!pkgJson) return;

  const { packageManager, addons, frontend } = config;
  const hasTurborepo = addons.includes("turborepo");
  const hasVitePlus = addons.includes("vite-plus");
  // Nuxt emits its static bundle via `generate`; every other frontend via `build`.
  const desktopBuildScript: DesktopWebScript = frontend.includes("nuxt") ? "generate" : "build";
  const webBuildCommand = getDesktopWebCommand(
    packageManager,
    { hasTurborepo, hasVitePlus },
    desktopBuildScript,
  );
  const webDevCommand = getDesktopWebCommand(packageManager, { hasTurborepo, hasVitePlus }, "dev");
  const localRunCommand = getLocalRunCommand(packageManager);

  pkgJson.scripts = {
    ...pkgJson.scripts,
    start: "electrobun dev",
    // No `dev` script on purpose: the root `dev` aggregate skips desktop so it
    // never auto-launches the native window. Use `dev:desktop` (dev:hmr) instead.
    // build* mirrors the official electrobun pattern (`vite build && electrobun
    // build`): build the web app, then electrobun. The root build serializes this
    // so package managers without topological ordering don't race on the web build.
    "dev:hmr": `concurrently "${localRunCommand} hmr" "electrobun dev --watch"`,
    hmr: webDevCommand,
    build: `${webBuildCommand} && electrobun build`,
    "build:stable": `${webBuildCommand} && electrobun build --env=stable`,
    "build:canary": `${webBuildCommand} && electrobun build --env=canary`,
    "check-types": "tsc --noEmit",
  };

  vfs.writeJson(appFile(config, "desktop", "package.json"), pkgJson);
}

function getDesktopWebCommand(
  packageManager: ProjectConfig["packageManager"],
  options: { hasTurborepo: boolean; hasVitePlus: boolean },
  script: DesktopWebScript,
): string {
  if (options.hasTurborepo) {
    return `turbo run ${script} -F web`;
  }

  if (options.hasVitePlus) {
    return `vp run --filter web ${script}`;
  }

  switch (packageManager) {
    case "npm":
      return `npm run ${script} --workspace web`;
    case "pnpm":
      return `pnpm -w --filter web ${script}`;
    case "bun":
    default:
      return `bun run --filter web ${script}`;
  }
}

function getLocalRunCommand(packageManager: ProjectConfig["packageManager"]): string {
  switch (packageManager) {
    case "npm":
      return "npm run";
    case "pnpm":
      return "pnpm run";
    case "bun":
    default:
      return "bun run";
  }
}

function updateDbPackageJson(vfs: VirtualFileSystem, config: ProjectConfig): void {
  const pkgJson = vfs.readJson<PackageJson>(pkgFile(config, "db", "package.json"));
  if (!pkgJson) return;

  pkgJson.name = scopedName(config, "db");
  pkgJson.scripts = pkgJson.scripts || {};

  const scripts = pkgJson.scripts;
  const { database, orm, dbSetup } = config;
  const dbSupport = getDbScriptSupport(config);
  const { isD1Alchemy } = dbSupport;

  if (database !== "none") {
    if (database === "sqlite" && dbSetup === "turso") {
      scripts["db:local"] = "turso dev --db-file local.db";
    }

    if (orm === "prisma") {
      if (dbSupport.hasDbPush) {
        scripts["db:push"] = "prisma db push";
      }
      scripts["db:generate"] = "prisma generate";
      scripts["db:migrate"] = "prisma migrate dev";
      scripts.postinstall ??= "prisma generate";
      if (!isD1Alchemy) {
        scripts["db:studio"] = "prisma studio";
      }
    } else if (orm === "drizzle") {
      if (dbSupport.hasDbPush) {
        scripts["db:push"] = "drizzle-kit push";
      }
      scripts["db:generate"] = "drizzle-kit generate";
      if (!isD1Alchemy) {
        scripts["db:studio"] = "drizzle-kit studio";
        scripts["db:migrate"] = "drizzle-kit migrate";
      }
    }
  }

  const hasDockerDeploy = config.webDeploy === "docker" || config.serverDeploy === "docker";
  if (dbSetup === "docker" && !hasDockerDeploy) {
    scripts["db:start"] = "docker compose up -d";
    scripts["db:watch"] = "docker compose up";
    scripts["db:stop"] = "docker compose stop";
    scripts["db:down"] = "docker compose down";
  }

  vfs.writeJson(pkgFile(config, "db", "package.json"), pkgJson);
}

function updateAuthPackageJson(vfs: VirtualFileSystem, config: ProjectConfig): void {
  const pkgJson = vfs.readJson<PackageJson>(pkgFile(config, "auth", "package.json"));
  if (!pkgJson) return;

  pkgJson.name = scopedName(config, "auth");
  vfs.writeJson(pkgFile(config, "auth", "package.json"), pkgJson);
}

function updateApiPackageJson(vfs: VirtualFileSystem, config: ProjectConfig): void {
  const pkgJson = vfs.readJson<PackageJson>(appFile(config, "api", "package.json"));
  if (!pkgJson) return;

  pkgJson.name = scopedName(config, "api");
  vfs.writeJson(appFile(config, "api", "package.json"), pkgJson);
}

function updateConfigPackageJson(vfs: VirtualFileSystem, config: ProjectConfig): void {
  const pkgJson = vfs.readJson<PackageJson>(pkgFile(config, "config", "package.json"));
  if (!pkgJson) return;

  pkgJson.name = scopedName(config, "config");
  vfs.writeJson(pkgFile(config, "config", "package.json"), pkgJson);
}

function updateEnvPackageJson(vfs: VirtualFileSystem, config: ProjectConfig): void {
  const pkgJson = vfs.readJson<PackageJson>(pkgFile(config, "env", "package.json"));
  if (!pkgJson) return;

  pkgJson.name = scopedName(config, "env");

  const hasWeb = hasWebFrontend(config.frontend);
  const hasNative = hasNativeFrontend(config.frontend);
  const needsServerEnv = config.backend !== "none" && config.backend !== "convex";

  const exports: Record<string, string> = {};

  if (needsServerEnv) {
    exports["./server"] = "./src/server.ts";
  }
  if (hasWeb) {
    exports["./web"] = "./src/web.ts";
  }
  if (hasNative) {
    exports["./native"] = "./src/native.ts";
  }

  pkgJson.exports = exports;

  vfs.writeJson(pkgFile(config, "env", "package.json"), pkgJson);
}

function updatePaymentsPackageJson(vfs: VirtualFileSystem, config: ProjectConfig): void {
  const pkgJson = vfs.readJson<PackageJson>(pkgFile(config, "payments", "package.json"));
  if (!pkgJson) return;

  pkgJson.name = scopedName(config, "payments");
  vfs.writeJson(pkgFile(config, "payments", "package.json"), pkgJson);
}

function updateEmailPackageJson(vfs: VirtualFileSystem, config: ProjectConfig): void {
  const pkgJson = vfs.readJson<PackageJson>(pkgFile(config, "email", "package.json"));
  if (!pkgJson) return;

  pkgJson.name = scopedName(config, "email");
  vfs.writeJson(pkgFile(config, "email", "package.json"), pkgJson);
}

function updateNotifiquePackageJson(vfs: VirtualFileSystem, config: ProjectConfig): void {
  const pkgJson = vfs.readJson<PackageJson>(pkgFile(config, "notifique", "package.json"));
  if (!pkgJson) return;

  pkgJson.name = scopedName(config, "notifique");
  vfs.writeJson(pkgFile(config, "notifique", "package.json"), pkgJson);
}

function updateAraraPackageJson(vfs: VirtualFileSystem, config: ProjectConfig): void {
  const pkgJson = vfs.readJson<PackageJson>(pkgFile(config, "arara", "package.json"));
  if (!pkgJson) return;

  pkgJson.name = scopedName(config, "arara");
  vfs.writeJson(pkgFile(config, "arara", "package.json"), pkgJson);
}

function updateUiPackageJson(vfs: VirtualFileSystem, config: ProjectConfig): void {
  const pkgJson = vfs.readJson<PackageJson>(pkgFile(config, "ui", "package.json"));
  if (!pkgJson) return;

  pkgJson.name = scopedName(config, "ui");
  vfs.writeJson(pkgFile(config, "ui", "package.json"), pkgJson);
}

function updateInfraPackageJson(vfs: VirtualFileSystem, config: ProjectConfig): void {
  const pkgJson = vfs.readJson<PackageJson>(pkgFile(config, "infra", "package.json"));
  if (!pkgJson) return;

  pkgJson.name = scopedName(config, "infra");
  vfs.writeJson(pkgFile(config, "infra", "package.json"), pkgJson);
}

function updateConvexPackageJson(vfs: VirtualFileSystem, config: ProjectConfig): void {
  const pkgJson = vfs.readJson<PackageJson>(pkgFile(config, "backend", "package.json"));
  if (!pkgJson) return;

  pkgJson.name = scopedName(config, "backend");
  pkgJson.scripts = pkgJson.scripts || {};
  vfs.writeJson(pkgFile(config, "backend", "package.json"), pkgJson);
}

function renameDevScriptsForAlchemy(vfs: VirtualFileSystem, config: ProjectConfig): void {
  const { serverDeploy, webDeploy, backend } = config;

  if (serverDeploy === "cloudflare" && backend !== "self") {
    const serverPkgPath = appFile(config, "server", "package.json");
    const serverPkg = vfs.readJson<PackageJson>(serverPkgPath);
    if (serverPkg?.scripts?.dev) {
      serverPkg.scripts["dev:bare"] = serverPkg.scripts.dev;
      delete serverPkg.scripts.dev;
      vfs.writeJson(serverPkgPath, serverPkg);
    }
  }

  if (webDeploy === "cloudflare") {
    const webPkgPath = appFile(config, "web", "package.json");
    const webPkg = vfs.readJson<PackageJson>(webPkgPath);
    if (webPkg?.scripts?.dev) {
      webPkg.scripts["dev:bare"] = webPkg.scripts.dev;
      delete webPkg.scripts.dev;
      vfs.writeJson(webPkgPath, webPkg);
    }
  }
}

function updateVitePlusPackageScripts(vfs: VirtualFileSystem, config: ProjectConfig): void {
  if (!config.addons.includes("vite-plus")) {
    return;
  }

  const webPkgPath = appFile(config, "web", "package.json");
  const webPkg = vfs.readJson<PackageJson>(webPkgPath);
  if (!webPkg?.scripts) {
    return;
  }

  const viteScriptReplacements: Record<string, string> = {
    vite: "vp dev",
    "vite dev": "vp dev",
    "vite build": "vp build",
    "vite preview": "vp preview",
    "vitest run": "vp test",
    // check-types stays pure `tsc --noEmit` (never rewrite to a production build)
  };

  for (const [scriptName, command] of Object.entries(webPkg.scripts)) {
    webPkg.scripts[scriptName] = viteScriptReplacements[command] ?? command;
  }

  vfs.writeJson(webPkgPath, webPkg);
}
