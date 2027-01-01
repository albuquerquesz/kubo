import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { $ } from "execa";

import { initializeGit } from "../src/helpers/core/git";
import { cliLog } from "../src/utils/terminal-output";

const IDENTITY_VARS = [
  "GIT_AUTHOR_NAME",
  "GIT_AUTHOR_EMAIL",
  "GIT_COMMITTER_NAME",
  "GIT_COMMITTER_EMAIL",
  "EMAIL",
  // Set inside git hooks: they would point the test at the real repository.
  "GIT_DIR",
  "GIT_WORK_TREE",
  "GIT_INDEX_FILE",
];

describe("initializeGit", () => {
  const originalEnv = { ...process.env };
  let projectDir: string;

  beforeEach(async () => {
    projectDir = await mkdtemp(join(tmpdir(), "kubo-git-"));
    await writeFile(join(projectDir, "README.md"), "# app\n");

    // A machine with no git identity: no global or system config, and no guessing.
    for (const name of IDENTITY_VARS) delete process.env[name];
    process.env.GIT_CONFIG_GLOBAL = "/dev/null";
    process.env.GIT_CONFIG_NOSYSTEM = "1";
    process.env.GIT_CONFIG_COUNT = "1";
    process.env.GIT_CONFIG_KEY_0 = "user.useConfigOnly";
    process.env.GIT_CONFIG_VALUE_0 = "true";
  });

  afterEach(async () => {
    for (const name of Object.keys(process.env)) {
      if (!(name in originalEnv)) delete process.env[name];
    }
    Object.assign(process.env, originalEnv);
    await rm(projectDir, { recursive: true, force: true });
  });

  it("warns and succeeds when the initial commit cannot be made", async () => {
    const warn = spyOn(cliLog, "warn").mockImplementation(() => {});

    try {
      const result = await initializeGit(projectDir, true);

      expect(result.isOk()).toBe(true);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0]?.[0]).toContain("initial commit was not made");

      // Files stay staged, so the user only has to commit.
      const { stdout } = await $({ cwd: projectDir })`git status --porcelain`;
      expect(stdout).toContain("A  README.md");
    } finally {
      warn.mockRestore();
    }
  });

  it("still fails when the files cannot be staged", async () => {
    await $({ cwd: projectDir })`git init`;
    await writeFile(join(projectDir, ".git", "index.lock"), "");

    const result = await initializeGit(projectDir, true);

    expect(result.isErr()).toBe(true);
  });
});
