import os from "node:os";

import { ANGULAR_NODE_RANGE } from "@kubojs/types";
import { Result } from "better-result";
import { $ } from "execa";
import pc from "picocolors";

/** Checks a `node --version` output against ANGULAR_NODE_RANGE. */
export function supportsAngular(nodeVersion: string): boolean {
  const [major = 0, minor = 0, patch = 0] = nodeVersion.replace(/^v/, "").split(".").map(Number);
  if (major >= 26) return true;
  if (major === 24) return minor >= 15;
  return major === 22 && (minor > 22 || (minor === 22 && patch >= 3));
}

export function getAngularNodeWarning(nodeVersion: string | null): string {
  if (nodeVersion && supportsAngular(nodeVersion)) return "";

  const found = nodeVersion ? `found ${nodeVersion}` : "no Node.js found";
  return `${pc.yellow("IMPORTANT:")} Angular needs Node.js\n   ${ANGULAR_NODE_RANGE} (${found}).\n   Update it before running the project: ${pc.blue("https://nodejs.org/en/download")}`;
}

/** The Angular CLI runs on the `node` of the machine, which may differ from this process. */
export async function getInstalledNodeVersion(): Promise<string | null> {
  const result = await Result.tryPromise({
    // Away from the project, so a version file in it does not change the answer.
    try: () => $({ cwd: os.tmpdir() })`node --version`,
    catch: () => null,
  });
  return result.isOk() ? result.value.stdout.trim() : null;
}
