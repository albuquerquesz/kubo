import type { ProjectConfig } from "@kubojs/types";

import type { VirtualFileSystem } from "../core/virtual-fs";
import { addPackageDependency, type AvailableDependencies } from "../utils/add-deps";
import { appFile, pkgFile } from "../layout-paths";

export function processBackendDeps(vfs: VirtualFileSystem, config: ProjectConfig): void {
  const { backend, runtime, api, auth } = config;

  if (backend === "convex") {
    const convexPath = pkgFile(config, "backend", "package.json");
    if (vfs.exists(convexPath)) {
      addPackageDependency({ vfs, packagePath: convexPath, dependencies: ["convex"] });
    }
    return;
  }

  const serverPath = appFile(config, "server", "package.json");
  if (!vfs.exists(serverPath) || backend === "self" || backend === "none") return;

  const deps: AvailableDependencies[] = [];
  const devDeps: AvailableDependencies[] = [];

  if (backend === "hono") {
    deps.push("hono");
    if (runtime === "node") deps.push("@hono/node-server");
  } else if (backend === "elysia") {
    deps.push("elysia", "@elysiajs/cors", "@sinclair/typebox");
    if (runtime === "node") deps.push("@elysiajs/node");
  } else if (backend === "express") {
    deps.push("express", "cors");
    devDeps.push("@types/express", "@types/cors");
  } else if (backend === "fastify") {
    deps.push("fastify", "@fastify/cors");
  } else if (backend === "nestjs") {
    deps.push(
      "@nestjs/common",
      "@nestjs/core",
      "@nestjs/platform-express",
      "class-transformer",
      "class-validator",
      "reflect-metadata",
      "rxjs",
    );
    devDeps.push("@types/express");
  }

  if (api === "trpc") {
    deps.push("@trpc/server");
    if (backend === "hono") deps.push("@hono/trpc-server");
    else if (backend === "elysia") deps.push("@elysiajs/trpc");
  } else if (api === "orpc") {
    deps.push("@orpc/server", "@orpc/openapi", "@orpc/zod");
  } else if (api === "orval" && backend === "hono") {
    deps.push("@hono/zod-validator");
  }

  if (auth === "better-auth") deps.push("better-auth");

  if (runtime === "node" && backend !== "nestjs") devDeps.push("tsx");
  if (runtime === "node") devDeps.push("@types/node");
  else if (runtime === "bun") devDeps.push("@types/bun");

  if (deps.length > 0 || devDeps.length > 0) {
    addPackageDependency({
      vfs,
      packagePath: serverPath,
      dependencies: deps,
      devDependencies: devDeps,
    });
  }
}
