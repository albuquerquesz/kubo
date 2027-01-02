import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { rm } from "node:fs/promises";
import { join } from "node:path";

import { create } from "../src";
import { SMOKE_DIR } from "./setup";

const shouldRun = process.env.BTS_BUILD_SAMPLES === "1";
const projectDir = join(SMOKE_DIR, "react-router-dev");
const webDir = join(projectDir, "apps/web");
const installTimeoutMs = 300_000;
const pageTimeoutMs = 120_000;

function findChrome() {
  const names = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"];
  const chrome = process.env.CHROME_PATH ?? names.map((name) => Bun.which(name)).find(Boolean);
  if (!chrome) throw new Error("Chrome not found. Install it or set CHROME_PATH.");
  return chrome;
}

// Answers the health check of the page, so the test does not need the generated server.
function startFakeApi() {
  return Bun.serve({
    port: 0,
    fetch: (request) =>
      Response.json([{ result: { data: "OK" } }], {
        headers: {
          "Access-Control-Allow-Origin": request.headers.get("origin") ?? "*",
          "Access-Control-Allow-Credentials": "true",
          "Access-Control-Allow-Headers": "content-type",
        },
      }),
  });
}

function getFreePort() {
  const server = Bun.serve({ port: 0, fetch: () => new Response() });
  const { port } = server;
  server.stop(true);
  return port;
}

async function openPage(url: string) {
  const browser = Bun.spawn(
    [
      findChrome(),
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--enable-logging=stderr",
      "--virtual-time-budget=10000",
      `--user-data-dir=${join(projectDir, ".chrome")}`,
      "--dump-dom",
      url,
    ],
    { stdout: "pipe", stderr: "pipe", timeout: 30_000 },
  );
  const [html, log] = await Promise.all([
    new Response(browser.stdout).text(),
    new Response(browser.stderr).text(),
    browser.exited,
  ]);
  return { html, errors: log.split("\n").filter((line) => line.includes("Uncaught")) };
}

describe.skipIf(!shouldRun)("React Router in development", () => {
  let api: ReturnType<typeof startFakeApi>;
  let dev: Bun.Subprocess | undefined;

  beforeAll(async () => {
    api = startFakeApi();
    const result = await create(projectDir, {
      frontend: ["react-router"],
      backend: "hono",
      runtime: "bun",
      database: "none",
      orm: "none",
      api: "trpc",
      auth: "none",
      payments: "none",
      addons: ["none"],
      examples: ["none"],
      dbSetup: "none",
      webDeploy: "none",
      serverDeploy: "none",
      packageManager: "bun",
      git: false,
      install: false,
      disableAnalytics: true,
      directoryConflict: "overwrite",
    });
    if (result.isErr()) throw result.error;

    await Bun.write(join(webDir, ".env"), `VITE_SERVER_URL=http://localhost:${api.port}\n`);
    const install = Bun.spawn(["bun", "install"], { cwd: projectDir, timeout: installTimeoutMs });
    expect(await install.exited).toBe(0);
  }, installTimeoutMs);

  afterAll(async () => {
    dev?.kill();
    await dev?.exited;
    api?.stop(true);
    await rm(projectDir, { recursive: true, force: true });
  });

  it(
    "runs the page in the browser and reaches the API",
    async () => {
      const port = getFreePort();
      const url = `http://localhost:${port}/`;
      dev = Bun.spawn(
        [join(webDir, "node_modules/.bin/react-router"), "dev", "--port", `${port}`],
        {
          cwd: webDir,
          stdout: "inherit",
          stderr: "inherit",
        },
      );

      // The first visits make Vite optimize the dependencies and reload the page.
      const deadline = Date.now() + pageTimeoutMs - 40_000;
      let page = await openPage(url);
      while (!page.html.includes("Connected") && Date.now() < deadline) {
        await Bun.sleep(1_000);
        page = await openPage(url);
      }

      expect(page.errors).toEqual([]);
      expect(page.html).toContain("Connected");
    },
    pageTimeoutMs,
  );
});
