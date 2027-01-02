import path from "node:path";

import { Result } from "better-result";

import type { Database, ProjectConfig } from "../../types";
import { addEnvVariablesToFile, type EnvVariable } from "../../utils/env-utils";
import { DatabaseSetupError } from "../../utils/errors";
import { getDbEnvTargetApp } from "../../utils/layout-paths";

export async function setupDockerCompose(
  config: ProjectConfig,
): Promise<Result<void, DatabaseSetupError>> {
  const { database, projectDir, projectName } = config;

  if (database === "none" || database === "sqlite") {
    return Result.ok(undefined);
  }

  const result = await Result.tryPromise({
    try: async () => {
      await writeEnvFile(projectDir, database, projectName, config);
    },
    catch: (e) =>
      new DatabaseSetupError({
        provider: "docker-compose",
        message: `Failed to setup docker compose env: ${e instanceof Error ? e.message : String(e)}`,
        cause: e,
      }),
  });

  return result.isErr() ? result : Result.ok(undefined);
}

async function writeEnvFile(
  projectDir: string,
  database: Database,
  projectName: string,
  project: Pick<ProjectConfig, "backend" | "layout">,
) {
  const targetApp = getDbEnvTargetApp(project);
  const envPath = path.join(projectDir, targetApp, ".env");
  const variables: EnvVariable[] = [
    {
      key: "DATABASE_URL",
      value: getDatabaseUrl(database, projectName),
      condition: true,
    },
  ];
  await addEnvVariablesToFile(envPath, variables);
}

function getDatabaseUrl(database: Database, projectName: string) {
  switch (database) {
    case "postgres":
      return `postgresql://postgres:password@localhost:5432/${projectName}`;
    case "mysql":
      // MySQL 8.4 sends its public key to a client without TLS, and the drivers refuse the key by
      // default. Only the URL of this local container accepts it, so remote databases stay protected.
      return `mysql://user:password@localhost:3306/${projectName}?allowPublicKeyRetrieval=true`;
    case "mongodb":
      return `mongodb://root:password@localhost:27017/${projectName}?authSource=admin`;
    default:
      return "";
  }
}
