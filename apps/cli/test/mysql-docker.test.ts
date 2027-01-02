import { afterEach, describe, expect, it } from "bun:test";
import { rm } from "node:fs/promises";
import { join } from "node:path";

import { create } from "../src";
import { SMOKE_DIR } from "./setup";

// Needs Docker and a free port 3306.
const shouldRun = process.env.BTS_DOCKER_SAMPLES === "1";
const parameter = "?allowPublicKeyRetrieval=true";
const readyTimeoutMs = 90_000;
const serverUrl = "http://localhost:3000";

async function createProject(orm: "drizzle" | "prisma") {
  const name = `mysql-${orm}`;
  const directory = join(SMOKE_DIR, name);
  const result = await create(directory, {
    frontend: ["tanstack-router"],
    backend: "hono",
    runtime: "bun",
    database: "mysql",
    orm,
    api: "none",
    auth: "better-auth",
    payments: "none",
    addons: ["none"],
    examples: ["none"],
    dbSetup: "docker",
    webDeploy: "none",
    serverDeploy: "none",
    packageManager: "bun",
    git: false,
    install: false,
    disableAnalytics: true,
    directoryConflict: "overwrite",
  });
  if (result.isErr()) throw result.error;
  return { directory, container: `${name}-mysql`, envFile: join(directory, "apps/server/.env") };
}

describe("MySQL in Docker", () => {
  it("lets the local container send its public key", async () => {
    const { directory, envFile } = await createProject("drizzle");

    expect(await Bun.file(envFile).text()).toContain(
      `DATABASE_URL=mysql://user:password@localhost:3306/mysql-drizzle${parameter}`,
    );
    await rm(directory, { recursive: true, force: true });
  });
});

describe.skipIf(!shouldRun)("MySQL in Docker with the newest drivers", () => {
  let cleanUp = async () => {};

  afterEach(() => cleanUp(), 60_000);

  async function run(cwd: string, ...command: string[]) {
    const child = Bun.spawn(command, { cwd, stdout: "pipe", stderr: "pipe", timeout: 120_000 });
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ]);
    if (exitCode !== 0) throw new Error(`${command.join(" ")} failed: ${stdout}${stderr}`);
    return stdout.trim();
  }

  async function waitUntil(isReady: () => Promise<boolean>, name: string) {
    const deadline = Date.now() + readyTimeoutMs;
    while (!(await isReady().catch(() => false))) {
      if (Date.now() > deadline) throw new Error(`${name} was not ready in time`);
      await Bun.sleep(500);
    }
  }

  // MySQL keeps a used login in memory and then stops asking for the public key, so each request
  // here is the first one after MySQL starts.
  it.each(["drizzle", "prisma"] as const)(
    "connects on a new volume and after a restart with %s",
    async (orm) => {
      const { directory, container, envFile } = await createProject(orm);
      cleanUp = async () => {
        await run(join(directory, "packages/db"), "docker", "compose", "down", "--volumes");
        await rm(directory, { recursive: true, force: true });
      };
      const waitForMysql = () =>
        waitUntil(
          async () =>
            (await run(
              directory,
              "docker",
              "inspect",
              "-f",
              "{{.State.Health.Status}}",
              container,
            )) === "healthy",
          "MySQL",
        );
      const restart = async () => {
        await run(directory, "docker", "restart", container);
        await waitForMysql();
      };

      async function request(path: string, body: Record<string, string>) {
        const server = Bun.spawn(["bun", "src/index.ts"], {
          cwd: join(directory, "apps/server"),
          stdout: "inherit",
          stderr: "inherit",
        });
        try {
          await waitUntil(async () => (await fetch(serverUrl)).ok, "The server");
          const response = await fetch(`${serverUrl}/api/auth/${path}/email`, {
            method: "POST",
            headers: { "content-type": "application/json", origin: "http://localhost:3001" },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(20_000),
          });
          return response.status;
        } finally {
          server.kill();
          await server.exited;
        }
      }

      await run(directory, "bun", "install");
      await run(directory, "bun", "run", "db:start");
      await waitForMysql();
      await run(directory, "bun", "run", "db:push");

      const user = { email: "ana@shop.com", password: "password-123" };
      await restart();
      expect(await request("sign-up", { ...user, name: "Ana" })).toBe(200);
      await restart();
      expect(await request("sign-in", user)).toBe(200);

      const url = await Bun.file(envFile).text();
      await Bun.write(envFile, url.replace(parameter, ""));
      await restart();
      // Drizzle fails at once. The Prisma pool keeps trying, so the request can also time out.
      const refusal = await request("sign-in", user).catch((error: Error) => error.name);
      expect([500, "TimeoutError"]).toContain(refusal);
    },
    300_000,
  );
});
