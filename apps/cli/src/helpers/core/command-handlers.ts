import path from "node:path";

import { intro, log, outro } from "@clack/prompts";
import { generateReproducibleCommand } from "@kubojs/template-generator";
import { Result, UnhandledException } from "better-result";
import fs from "fs-extra";
import pc from "picocolors";

import { getDefaultConfig } from "../../constants";
import { canPromptForInput, gatherConfig } from "../../prompts/config-prompts";
import { getProjectName } from "../../prompts/project-name";
import type { CreateInput, DirectoryConflict, ProjectConfig } from "../../types";
import { type TelemetryMode, trackCreateEvent } from "../../utils/analytics";
import { cliColors } from "../../utils/cli-colors";
import {
  validateAddonsAgainstFrontends,
  validateTestingAgainstFrontends,
} from "../../utils/compatibility-rules";
import { isSilent, runWithContextAsync } from "../../utils/context";
import { displayConfig } from "../../utils/display-config";
import {
  type AppError,
  CLIError,
  DirectoryConflictError,
  ProjectCreationError,
  UserCancelledError,
  displayError,
} from "../../utils/errors";
import { validateAgentSafePathInput } from "../../utils/input-hardening";
import { redeemLayoutCode, validateCreateLayout } from "../../utils/layout-input";
import { handleDirectoryConflict, setupProjectDirectory } from "../../utils/project-directory";
import { addToHistory } from "../../utils/project-history";
import { validateProjectName } from "../../utils/project-name-validation";
import { renderTitle } from "../../utils/render-title";
import { getTemplateConfig, getTemplateDescription } from "../../utils/templates";
import { cliConsola } from "../../utils/terminal-output";
import {
  getProvidedFlags,
  processAndValidateFlags,
  processProvidedFlagsWithoutValidation,
  validateConfigCompatibility,
} from "../../validation";
import { createProject } from "./create-project";
import { mergeResolvedDbSetupOptions } from "./db-setup-options";

export interface CreateHandlerOptions {
  silent?: boolean;
}

/**
 * Result type for project creation
 */
export interface CreateProjectResult {
  success: boolean;
  projectConfig: ProjectConfig;
  reproducibleCommand: string;
  timeScaffolded: string;
  elapsedTimeMs: number;
  projectDirectory: string;
  relativePath: string;
  error?: string;
}

/**
 * Create an empty/failed result
 */
function createEmptyResult(
  timeScaffolded: string,
  elapsedTimeMs: number,
  error?: string,
): CreateProjectResult {
  return {
    success: false,
    projectConfig: {
      projectName: "",
      projectDir: "",
      relativePath: "",
      database: "none",
      orm: "none",
      backend: "none",
      runtime: "none",
      frontend: [],
      addons: [],
      examples: [],
      testing: [],
      auth: "none",
      payments: [],
      observability: [],
      communication: [],
      git: false,
      packageManager: "npm",
      install: false,
      dbSetup: "none",
      api: "none",
      webDeploy: "none",
      serverDeploy: "none",
    } satisfies ProjectConfig,
    reproducibleCommand: "",
    timeScaffolded,
    elapsedTimeMs,
    projectDirectory: "",
    relativePath: "",
    error,
  };
}

type CreateHandlerError =
  | UserCancelledError
  | CLIError
  | DirectoryConflictError
  | ProjectCreationError
  | UnhandledException;

export async function createProjectHandler(
  input: CreateInput & { projectName?: string },
  options: CreateHandlerOptions = {},
): Promise<CreateProjectResult | undefined> {
  const { silent = false } = options;

  return runWithContextAsync({ silent }, async () => {
    const startTime = Date.now();
    const timeScaffolded = new Date().toISOString();

    const result = await createProjectHandlerInternal(input, startTime, timeScaffolded);
    const mode = getTelemetryMode(input);

    if (result.isOk()) {
      if (!input.dryRun) {
        await trackCreateEvent(
          {
            outcome: "success",
            mode,
            durationMs: result.value.elapsedTimeMs,
            config: result.value.projectConfig,
          },
          input.disableAnalytics,
        );
      }
      return result.value;
    }

    const error = result.error;
    const elapsedTimeMs = Date.now() - startTime;
    const cancelled = UserCancelledError.is(error);

    if (!input.dryRun) {
      await trackCreateEvent(
        {
          outcome: cancelled ? "cancelled" : "failure",
          mode,
          durationMs: elapsedTimeMs,
          errorCategory: cancelled ? undefined : getErrorCategory(error),
        },
        input.disableAnalytics,
      );
    }

    if (cancelled) {
      if (isSilent()) {
        return createEmptyResult(timeScaffolded, elapsedTimeMs, error.message);
      }
      // In CLI mode, just return undefined (the cancel UI was already shown)
      return undefined;
    }

    // For silent mode, always return a failed result instead of throwing
    if (isSilent()) {
      return createEmptyResult(timeScaffolded, elapsedTimeMs, error.message);
    }

    // In CLI mode, display error and exit
    displayError(error as AppError);
    process.exit(1);
  });
}

/** `--layout` and `--layout-code` are exclusive; a code is redeemed (and consumed) here. */
async function resolveInputLayout(
  input: CreateInput,
): Promise<Result<CreateInput["layout"], CLIError>> {
  if (input.layoutCode === undefined) return Result.ok(input.layout);
  if (input.layout !== undefined) {
    return Result.err(new CLIError({ message: "Use either --layout or --layout-code, not both." }));
  }
  if (input.dryRun) {
    return Result.err(
      new CLIError({
        message: "--layout-code is single-use and cannot be combined with --dry-run.",
      }),
    );
  }
  return redeemLayoutCode(input.layoutCode);
}

/** Stack-selecting flags; their presence means the user chose the stack via flags, not prompts. */
const STACK_FLAG_KEYS = [
  "database",
  "orm",
  "backend",
  "runtime",
  "frontend",
  "api",
  "auth",
  "payments",
  "addons",
  "examples",
  "dbSetup",
  "webDeploy",
  "serverDeploy",
] as const satisfies ReadonlyArray<keyof CreateInput>;

function getTelemetryMode(input: CreateInput): TelemetryMode {
  if (input.template && input.template !== "none") return "template";
  if (input.yes) return "yes";
  if (isSilent() || STACK_FLAG_KEYS.some((key) => input[key] !== undefined)) return "flags";
  return "interactive";
}

function getTag(value: unknown): string | undefined {
  if (typeof value !== "object" || value === null || !("_tag" in value)) return undefined;
  return typeof value._tag === "string" ? value._tag : undefined;
}

/** Error class names only (e.g. `CLIError:ValidationError`), never messages or paths. */
function getErrorCategory(error: CreateHandlerError): string {
  const tag = getTag(error) ?? "UnknownError";
  const causeTag = "cause" in error ? getTag(error.cause) : undefined;
  return causeTag ? `${tag}:${causeTag}` : tag;
}

async function createProjectHandlerInternal(
  input: CreateInput & { projectName?: string },
  startTime: number,
  timeScaffolded: string,
): Promise<Result<CreateProjectResult, CreateHandlerError>> {
  return Result.gen(async function* () {
    if (!isSilent() && input.renderTitle !== false) {
      renderTitle();
    }
    if (!isSilent()) intro(cliColors.bright("Creating a new kubojs project"));

    if (!isSilent() && input.yolo) {
      cliConsola.fatal("YOLO mode enabled - skipping checks. Things may break!");
    }

    // Resolve and validate the layout before any directory is created or file is written.
    const layout = yield* validateCreateLayout(yield* Result.await(resolveInputLayout(input)));

    let currentPathInput: string;
    if (isSilent()) {
      const silentProjectName = yield* Result.await(resolveProjectNameForSilent(input));
      currentPathInput = silentProjectName;
    } else if (input.yes && input.projectName) {
      currentPathInput = input.projectName;
    } else if (input.yes) {
      const defaultConfig = getDefaultConfig();
      let defaultName: string = defaultConfig.relativePath;
      let counter = 1;
      while (
        (await fs.pathExists(path.resolve(process.cwd(), defaultName))) &&
        (await fs.readdir(path.resolve(process.cwd(), defaultName))).length > 0
      ) {
        defaultName = `${defaultConfig.projectName}-${counter}`;
        counter++;
      }
      currentPathInput = defaultName;
    } else {
      // getProjectName may throw UserCancelledError
      const projectNameResult = yield* Result.await(
        Result.tryPromise({
          try: async () => getProjectName(input.projectName),
          catch: (e: unknown) => {
            if (e instanceof UserCancelledError) return e;
            return new CLIError({
              message: e instanceof Error ? e.message : String(e),
              cause: e,
            });
          },
        }),
      );
      currentPathInput = projectNameResult;
    }

    yield* validateResolvedProjectPathInput(currentPathInput);

    // Handle directory conflict
    let finalPathInput: string;
    let shouldClearDirectory: boolean;

    const conflictResult = yield* Result.await(
      handleDirectoryConflictResult(currentPathInput, input.directoryConflict),
    );
    finalPathInput = conflictResult.finalPathInput;
    shouldClearDirectory = conflictResult.shouldClearDirectory;
    yield* validateResolvedProjectPathInput(finalPathInput);

    let finalResolvedPath: string;
    let finalBaseName: string;

    if (input.dryRun) {
      finalResolvedPath =
        finalPathInput === "." ? process.cwd() : path.resolve(process.cwd(), finalPathInput);
      finalBaseName = path.basename(finalResolvedPath);
    } else {
      // Setup project directory
      const setupResult = yield* Result.await(
        Result.tryPromise({
          try: async () => setupProjectDirectory(finalPathInput, shouldClearDirectory),
          catch: (e: unknown) => {
            if (e instanceof UserCancelledError) return e;
            return new CLIError({
              message: e instanceof Error ? e.message : String(e),
              cause: e,
            });
          },
        }),
      );
      finalResolvedPath = setupResult.finalResolvedPath;
      finalBaseName = setupResult.finalBaseName;
    }

    const originalInput = {
      ...input,
      projectDirectory: input.projectName,
    };

    const providedFlags = getProvidedFlags(originalInput);

    let cliInput = originalInput;

    // Handle template
    if (input.template && input.template !== "none") {
      const templateConfig = getTemplateConfig(input.template);
      if (templateConfig) {
        const templateName = input.template.toUpperCase();
        const templateDescription = getTemplateDescription(input.template);
        if (!isSilent()) {
          log.message(pc.bold(cliColors.bright(`Using template: ${pc.white(templateName)}`)));
          log.message(pc.dim(`   ${templateDescription}`));
        }
        const userOverrides: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(originalInput)) {
          if (value !== undefined) {
            userOverrides[key] = value;
          }
        }
        cliInput = {
          ...templateConfig,
          ...userOverrides,
          template: input.template,
          projectDirectory: originalInput.projectDirectory,
        };
      }
    }

    // Build config
    let config: ProjectConfig;
    if (cliInput.yes) {
      const flagConfigResult = processProvidedFlagsWithoutValidation(cliInput, finalBaseName);
      if (flagConfigResult.isErr()) {
        return Result.err(
          new CLIError({ message: flagConfigResult.error.message, cause: flagConfigResult.error }),
        );
      }
      const flagConfig = flagConfigResult.value;

      config = {
        ...getDefaultConfig(),
        ...flagConfig,
        projectName: finalBaseName,
        projectDir: finalResolvedPath,
        relativePath: finalPathInput,
      };

      // Validate config compatibility
      const validationResult = validateConfigCompatibility(config, providedFlags, cliInput);
      if (validationResult.isErr()) {
        return Result.err(
          new CLIError({ message: validationResult.error.message, cause: validationResult.error }),
        );
      }

      if (!isSilent()) {
        log.info(pc.yellow("Using default/flag options (config prompts skipped):"));
        log.message(displayConfig(config));
      }
    } else {
      // Process and validate flags
      const flagConfigResult = processAndValidateFlags(cliInput, providedFlags, finalBaseName);
      if (flagConfigResult.isErr()) {
        return Result.err(
          new CLIError({ message: flagConfigResult.error.message, cause: flagConfigResult.error }),
        );
      }
      const flagConfig = flagConfigResult.value;
      const { projectName: _projectNameFromFlags, ...otherFlags } = flagConfig;

      if (!isSilent() && Object.keys(otherFlags).length > 0) {
        log.info(pc.yellow("Using these pre-selected options:"));
        log.message(displayConfig(otherFlags));
        log.message("");
      }

      // gatherConfig may throw UserCancelledError
      const gatherResult = yield* Result.await(
        Result.tryPromise({
          try: async () =>
            gatherConfig(flagConfig, finalBaseName, finalResolvedPath, finalPathInput),
          catch: (e: unknown) => {
            if (e instanceof UserCancelledError) return e;
            return new CLIError({
              message: e instanceof Error ? e.message : String(e),
              cause: e,
            });
          },
        }),
      );
      config = gatherResult;

      // Flags are checked on their own, before the prompts add the rest of the stack.
      if (canPromptForInput() && !isSilent()) {
        const validationResult = validateConfigCompatibility(config, providedFlags, cliInput);
        if (validationResult.isErr()) {
          return Result.err(
            new CLIError({
              message: validationResult.error.message,
              cause: validationResult.error,
            }),
          );
        }
      }
    }

    const effectiveDbSetupOptions = mergeResolvedDbSetupOptions(
      config.dbSetup,
      config.dbSetupOptions,
      {
        manualDb: cliInput.manualDb ?? input.manualDb,
        dbSetupOptions: cliInput.dbSetupOptions ?? input.dbSetupOptions,
      },
    );

    if (effectiveDbSetupOptions) {
      config = {
        ...config,
        dbSetupOptions: effectiveDbSetupOptions,
      };
    }

    if (layout) {
      config = { ...config, layout };
    }

    if (input.architecture) {
      config = { ...config, architecture: input.architecture };
    }

    if (!input.yolo) {
      const addonsValidationResult = validateAddonsAgainstFrontends(
        config.addons,
        config.frontend,
        config.auth,
        config.backend,
        config.runtime,
      );
      if (addonsValidationResult.isErr()) {
        return Result.err(new CLIError({ message: addonsValidationResult.error.message }));
      }

      const testingValidationResult = validateTestingAgainstFrontends(
        config.testing,
        config.frontend,
      );
      if (testingValidationResult.isErr()) {
        return Result.err(new CLIError({ message: testingValidationResult.error.message }));
      }
    }

    const reproducibleCommand = generateReproducibleCommand(config);

    if (input.dryRun) {
      const elapsedTimeMs = Date.now() - startTime;

      if (!isSilent()) {
        if (shouldClearDirectory) {
          log.warn(
            pc.yellow(
              `Dry run: directory "${finalPathInput}" would be cleared due to overwrite strategy.`,
            ),
          );
        }
        log.success(pc.green("Dry run validation passed. No files were written."));
        log.message(pc.dim(`Target directory: ${finalResolvedPath}`));
        log.message(pc.dim(`Run without --dry-run to create the project.`));
        outro(cliColors.signal("Dry run complete."));
      }

      return Result.ok({
        success: true,
        projectConfig: config,
        reproducibleCommand,
        timeScaffolded,
        elapsedTimeMs,
        projectDirectory: config.projectDir,
        relativePath: config.relativePath,
      });
    }

    // Create the project
    yield* Result.await(
      createProject(config, {
        manualDb: cliInput.manualDb ?? input.manualDb,
        dbSetupOptions: effectiveDbSetupOptions,
      }),
    );

    if (!isSilent()) {
      log.success(
        cliColors.bright(
          `You can reproduce this setup with the following command:\n${reproducibleCommand}`,
        ),
      );
    }

    // Track locally in history.json (non-fatal)
    const historyResult = await addToHistory(config, reproducibleCommand);
    if (historyResult.isErr() && !isSilent()) {
      log.warn(pc.yellow(historyResult.error.message));
    }

    const elapsedTimeMs = Date.now() - startTime;
    if (!isSilent()) {
      const elapsedTimeInSeconds = (elapsedTimeMs / 1000).toFixed(2);
      outro(
        cliColors.signal(
          `Project created successfully in ${pc.bold(elapsedTimeInSeconds)} seconds!`,
        ),
      );
    }

    return Result.ok({
      success: true,
      projectConfig: config,
      reproducibleCommand,
      timeScaffolded,
      elapsedTimeMs,
      projectDirectory: config.projectDir,
      relativePath: config.relativePath,
    });
  });
}

interface DirectoryConflictResult {
  finalPathInput: string;
  shouldClearDirectory: boolean;
}

function isPathWithinCwd(targetPath: string) {
  const resolved = path.resolve(targetPath);
  const rel = path.relative(process.cwd(), resolved);
  return !rel.startsWith("..") && !path.isAbsolute(rel);
}

function validateResolvedProjectPathInput(candidate: string): Result<void, CLIError> {
  const hardeningResult = validateAgentSafePathInput(candidate, "projectName");
  if (hardeningResult.isErr()) {
    return Result.err(
      new CLIError({
        message: hardeningResult.error.message,
        cause: hardeningResult.error,
      }),
    );
  }

  if (candidate === ".") {
    return Result.ok(undefined);
  }

  const finalDirName = path.basename(candidate);
  const validationResult = validateProjectName(finalDirName);
  if (validationResult.isErr()) {
    return Result.err(
      new CLIError({
        message: validationResult.error.message,
        cause: validationResult.error,
      }),
    );
  }

  if (!isPathWithinCwd(candidate)) {
    return Result.err(
      new CLIError({
        message: "Project path must be within current directory",
      }),
    );
  }

  return Result.ok(undefined);
}

async function resolveProjectNameForSilent(
  input: CreateInput & { projectName?: string },
): Promise<Result<string, CLIError>> {
  const defaultConfig = getDefaultConfig();
  const rawProjectName = input.projectName?.trim() || undefined;
  const candidate = rawProjectName ?? defaultConfig.relativePath;
  return Result.ok(candidate);
}

async function handleDirectoryConflictResult(
  currentPathInput: string,
  strategy?: DirectoryConflict,
): Promise<
  Result<DirectoryConflictResult, UserCancelledError | CLIError | DirectoryConflictError>
> {
  if (strategy) {
    return handleDirectoryConflictProgrammatically(currentPathInput, strategy);
  }

  // Use interactive handler
  return Result.tryPromise({
    try: async () => handleDirectoryConflict(currentPathInput),
    catch: (e: unknown) => {
      if (e instanceof UserCancelledError) return e;
      if (e instanceof CLIError) return e;
      return new CLIError({
        message: e instanceof Error ? e.message : String(e),
        cause: e,
      });
    },
  });
}

async function handleDirectoryConflictProgrammatically(
  currentPathInput: string,
  strategy: DirectoryConflict,
): Promise<Result<DirectoryConflictResult, DirectoryConflictError>> {
  const currentPath = path.resolve(process.cwd(), currentPathInput);

  if (!(await fs.pathExists(currentPath))) {
    return Result.ok({ finalPathInput: currentPathInput, shouldClearDirectory: false });
  }

  const dirContents = await fs.readdir(currentPath);
  const isNotEmpty = dirContents.length > 0;

  if (!isNotEmpty) {
    return Result.ok({ finalPathInput: currentPathInput, shouldClearDirectory: false });
  }

  switch (strategy) {
    case "overwrite":
      return Result.ok({ finalPathInput: currentPathInput, shouldClearDirectory: true });

    case "merge":
      return Result.ok({ finalPathInput: currentPathInput, shouldClearDirectory: false });

    case "increment": {
      let counter = 1;
      const baseName = currentPathInput;
      let finalPathInput = `${baseName}-${counter}`;

      while (
        (await fs.pathExists(path.resolve(process.cwd(), finalPathInput))) &&
        (await fs.readdir(path.resolve(process.cwd(), finalPathInput))).length > 0
      ) {
        counter++;
        finalPathInput = `${baseName}-${counter}`;
      }

      return Result.ok({ finalPathInput, shouldClearDirectory: false });
    }

    case "error":
      return Result.err(new DirectoryConflictError({ directory: currentPathInput }));

    default:
      return Result.err(new DirectoryConflictError({ directory: currentPathInput }));
  }
}
