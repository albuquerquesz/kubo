import type { ProjectConfig } from "@kubojs/types";

import type { VirtualFileSystem } from "../core/virtual-fs";
import { addPackageDependency } from "../utils/add-deps";
import { appFile } from "../layout-paths";

type PackageJson = {
  scripts?: Record<string, string>;
  [key: string]: unknown;
};

export function processRuntimeDeps(vfs: VirtualFileSystem, config: ProjectConfig): void {
  const { runtime, backend } = config;

  if (backend === "convex" || backend === "self" || runtime === "none") return;

  const serverPath = appFile(config, "server", "package.json");
  if (!vfs.exists(serverPath)) return;

  const pkgJson = vfs.readJson<PackageJson>(serverPath);
  if (!pkgJson) return;

  pkgJson.scripts = pkgJson.scripts || {};

  if (runtime === "bun") {
    pkgJson.scripts.dev = "bun run --hot src/index.ts";
    pkgJson.scripts.start = "bun run dist/index.mjs";

    addPackageDependency({
      vfs,
      packagePath: serverPath,
      devDependencies: ["@types/bun"],
    });
  } else if (runtime === "node") {
    // tsx does not emit decorator metadata, which NestJS needs for injection and validation.
    const isNest = backend === "nestjs";
    pkgJson.scripts.dev = isNest
      ? 'tsdown --watch --on-success "node dist/index.mjs"'
      : "tsx watch src/index.ts";
    pkgJson.scripts.start = "node dist/index.mjs";

    addPackageDependency({
      vfs,
      packagePath: serverPath,
      devDependencies: isNest ? ["@types/node"] : ["tsx", "@types/node"],
    });

    if (backend === "hono") {
      addPackageDependency({
        vfs,
        packagePath: serverPath,
        dependencies: ["@hono/node-server"],
      });
    } else if (backend === "elysia") {
      addPackageDependency({
        vfs,
        packagePath: serverPath,
        dependencies: ["@elysiajs/node"],
      });
    }
  }

  vfs.writeJson(serverPath, pkgJson);
}
