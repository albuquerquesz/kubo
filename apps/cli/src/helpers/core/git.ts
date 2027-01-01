import { Result } from "better-result";
import { $ } from "execa";
import pc from "picocolors";

import { ProjectCreationError } from "../../utils/errors";
import { cliLog } from "../../utils/terminal-output";

export async function initializeGit(
  projectDir: string,
  useGit: boolean,
): Promise<Result<void, ProjectCreationError>> {
  if (!useGit) return Result.ok(undefined);

  const gitVersionResult = await $({
    cwd: projectDir,
    reject: false,
    stderr: "pipe",
  })`git --version`;

  if (gitVersionResult.exitCode !== 0) {
    cliLog.warn(pc.yellow("Git is not installed"));
    return Result.ok(undefined);
  }

  const result = await $({
    cwd: projectDir,
    reject: false,
    stderr: "pipe",
  })`git init`;

  if (result.exitCode !== 0) {
    return Result.err(
      new ProjectCreationError({
        phase: "git-initialization",
        message: `Git initialization failed: ${result.stderr}`,
      }),
    );
  }

  const added = await Result.tryPromise({
    try: async () => {
      await $({ cwd: projectDir })`git add -A`;
    },
    catch: (e) =>
      new ProjectCreationError({
        phase: "git-initialization",
        message: `Git add failed: ${e instanceof Error ? e.message : String(e)}`,
        cause: e,
      }),
  });
  if (added.isErr()) return added;

  const commit = await $({
    cwd: projectDir,
    reject: false,
    stderr: "pipe",
  })`git commit -m ${"initial commit"}`;

  // The project is already created at this point: a missing git identity (or a
  // failing hook or signing setup) must not turn that into a failed run.
  if (commit.exitCode !== 0) {
    cliLog.warn(
      pc.yellow(
        `The initial commit was not made. Fix the problem below, then run: git commit -m "initial commit"\n${commit.stderr || commit.stdout}`,
      ),
    );
  }

  return Result.ok(undefined);
}
