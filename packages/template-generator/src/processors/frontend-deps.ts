import type { ProjectConfig } from "@kubojs/types";

import type { VirtualFileSystem } from "../core/virtual-fs";
import { addPackageDependency, type PackageJson } from "../utils/add-deps";
import { appFile } from "../layout-paths";

// The Angular compiler accepts TypeScript 6.0 and nothing newer.
const ANGULAR_TYPESCRIPT_VERSION = "~6.0.3";

/** One TypeScript version for the whole workspace, in the range the Angular compiler accepts. */
export function alignAngularTypeScript(vfs: VirtualFileSystem, config: ProjectConfig): void {
  if (!config.frontend.includes("angular")) return;

  for (const packagePath of vfs.getAllFiles()) {
    if (!packagePath.endsWith("package.json")) continue;
    if (!vfs.readJson<PackageJson>(packagePath)?.devDependencies?.typescript) continue;

    addPackageDependency({
      vfs,
      packagePath,
      customDevDependencies: { typescript: ANGULAR_TYPESCRIPT_VERSION },
    });
  }
}

export function processFrontendDeps(vfs: VirtualFileSystem, config: ProjectConfig): void {
  const { addons, frontend, webDeploy } = config;

  if (
    !frontend.includes("astro") ||
    addons.includes("electrobun") ||
    addons.includes("tauri") ||
    webDeploy === "cloudflare" ||
    webDeploy === "vercel"
  ) {
    return;
  }

  const webPackagePath = appFile(config, "web", "package.json");
  if (!vfs.exists(webPackagePath)) return;

  addPackageDependency({
    vfs,
    packagePath: webPackagePath,
    dependencies: ["@astrojs/node"],
  });
}
