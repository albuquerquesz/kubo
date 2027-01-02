import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { chmod, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { installDependencies } from "../src/helpers/core/install-dependencies";
import type { PackageManager } from "../src/types";

const changedVariables = ["PATH", "BTS_SKIP_EXTERNAL_COMMANDS", "BTS_TEST_MODE", "CI"];

const ESCAPE = "\u001b";
const TERMINAL_TOKEN = new RegExp(`${ESCAPE}\\[[\\d;?]*[A-Za-z]|[\\s\\S]`, "gu");

/** What a terminal shows after the cursor movements and erasures that the spinner writes. */
function renderScreen(output: string) {
  const lines = [""];
  let row = 0;
  let column = 0;

  // Each item is a whole escape sequence or a single character.
  for (const token of output.match(TERMINAL_TOKEN) ?? []) {
    const isSequence = token.length > 1 && token.startsWith(ESCAPE);
    const command = isSequence ? token.at(-1) : undefined;
    const count = token.slice(2, -1);
    if (command === "A") row = Math.max(0, row - Number(count || 1));
    if (command === "G") column = Number(count || 1) - 1;
    if (command === "J") {
      lines.length = row + 1;
      lines[row] = (lines[row] ?? "").slice(0, column);
    }
    if (command) continue;
    if (token === "\n") {
      row += 1;
      column = 0;
      lines[row] ??= "";
      continue;
    }
    const line = (lines[row] ?? "").padEnd(column);
    lines[row] = line.slice(0, column) + token + line.slice(column + 1);
    column += 1;
  }

  return lines;
}

describe("slow dependency installation", () => {
  let directory = "";
  let originalValues: Array<[string, string | undefined]> = [];

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), "kubo-install-"));
    originalValues = changedVariables.map((name) => [name, process.env[name]]);
    delete process.env.BTS_SKIP_EXTERNAL_COMMANDS;
    delete process.env.BTS_TEST_MODE;
    // In CI the spinner prints plain lines and never erases them, unlike in a user's terminal.
    delete process.env.CI;
    process.env.PATH = `${directory}:${process.env.PATH}`;
  });

  afterEach(async () => {
    for (const [name, value] of originalValues) {
      delete process.env[name];
      if (value !== undefined) process.env[name] = value;
    }
    await rm(directory, { recursive: true, force: true });
  });

  async function install(packageManager: PackageManager, seconds: number, slowInstallMs: number) {
    const command = join(directory, packageManager);
    await Bun.write(command, `#!/bin/sh\nsleep ${seconds}\ntouch installed\n`);
    await chmod(command, 0o755);

    const written: string[] = [];
    const write = spyOn(process.stdout, "write").mockImplementation((chunk) => {
      written.push(String(chunk));
      return true;
    });
    const result = await installDependencies({
      projectDir: directory,
      packageManager,
      slowInstallMs,
    }).finally(() => write.mockRestore());

    return {
      output: written.join(""),
      isOk: result.isOk(),
      isInstalled: await Bun.file(join(directory, "installed")).exists(),
    };
  }

  it("warns about Bun and lets the installation finish", async () => {
    const { output, isOk, isInstalled } = await install("bun", 0.5, 50);

    expect(output).toContain("bun install is still running");
    expect(output).toContain("bun upgrade");
    expect(isOk).toBe(true);
    expect(isInstalled).toBe(true);
  });

  it("leaves no spinner line on the screen", async () => {
    const { output } = await install("bun", 0.8, 300);
    const screen = renderScreen(output);

    expect(screen.filter((line) => line.includes("Running bun install"))).toEqual([]);
    expect(screen.filter((line) => line.includes("bun install is still running"))).toHaveLength(1);
    expect(screen.join("\n")).toContain("Dependencies installed successfully");
  });

  it("does not blame Bun when another package manager is slow", async () => {
    const { output, isInstalled } = await install("pnpm", 0.5, 50);

    expect(output).toContain("pnpm install is still running");
    expect(output).not.toContain("bun upgrade");
    expect(isInstalled).toBe(true);
  });

  it("stays quiet when the installation is fast", async () => {
    const { output, isOk } = await install("bun", 0, 5_000);

    expect(output).not.toContain("still running");
    expect(isOk).toBe(true);
  });
});
