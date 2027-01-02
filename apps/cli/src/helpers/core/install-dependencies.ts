import { Result } from "better-result";
import { $ } from "execa";
import pc from "picocolors";

import type { Addons, PackageManager } from "../../types";
import { ProjectCreationError } from "../../utils/errors";
import { shouldSkipExternalCommands } from "../../utils/external-commands";
import { cliLog, createSpinner } from "../../utils/terminal-output";

const SLOW_INSTALL_MS = 120_000;

function getSlowInstallMessage(packageManager: PackageManager) {
  const nextStep =
    packageManager === "bun"
      ? 'Bun sometimes stops forever at "Resolving dependencies". If nothing changes, press Ctrl+C and run "bun install" in the project folder. If it stops again, run "bun upgrade" or use another package manager.'
      : `If nothing changes, press Ctrl+C and run "${packageManager} install" in the project folder, or use another package manager.`;

  return `${packageManager} install is still running. It may only be a slow connection, so it was not stopped. ${nextStep}`;
}

export async function installDependencies({
  projectDir,
  packageManager,
  slowInstallMs = SLOW_INSTALL_MS,
}: {
  projectDir: string;
  packageManager: PackageManager;
  addons?: Addons[];
  slowInstallMs?: number;
}): Promise<Result<void, ProjectCreationError>> {
  if (shouldSkipExternalCommands()) {
    return Result.ok(undefined);
  }

  const s = createSpinner();

  const installMessage = `Running ${packageManager} install...`;

  s.start(installMessage);

  const slowInstallTimer = setTimeout(() => {
    // A message written over an active spinner leaves one of its lines on the screen.
    s.clear();
    cliLog.warn(getSlowInstallMessage(packageManager));
    s.start(installMessage);
  }, slowInstallMs);

  const result = await Result.tryPromise({
    try: async () => {
      await $({
        cwd: projectDir,
        stderr: "inherit",
      })`${packageManager} install`;
    },
    catch: (e) =>
      new ProjectCreationError({
        phase: "dependency-installation",
        message: `Installation error: ${e instanceof Error ? e.message : String(e)}`,
        cause: e,
      }),
  });

  clearTimeout(slowInstallTimer);

  if (result.isOk()) {
    s.stop("Dependencies installed successfully");
  } else {
    s.stop(pc.red("Failed to install dependencies"));
  }

  return result;
}
