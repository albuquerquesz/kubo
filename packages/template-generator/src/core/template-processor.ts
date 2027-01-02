import {
  getLayoutPackageScope,
  getPublicEnvKey,
  getStripePublicEnvKey,
  getWebPort,
  hasReactFrontend,
  type ProjectConfig,
} from "@kubojs/types";
import Handlebars from "handlebars";
import isBinaryPath from "is-binary-path";

import { getSentryServerPackage, getSentryWebPackage } from "../sentry-packages";
import { registerLayoutHelpers } from "./layout-helpers";

registerLayoutHelpers(Handlebars);
Handlebars.registerHelper("eq", (a, b) => a === b);
Handlebars.registerHelper("ne", (a, b) => a !== b);
Handlebars.registerHelper("and", (...args) => args.slice(0, -1).every(Boolean));
Handlebars.registerHelper("or", (...args) => args.slice(0, -1).some(Boolean));
Handlebars.registerHelper("not", (a) => !a);
Handlebars.registerHelper("includes", (arr, val) => {
  if (Array.isArray(arr)) return arr.includes(val);
  if (typeof arr === "string") return arr === val;
  return false;
});
Handlebars.registerHelper("webPort", (frontend) => {
  return getWebPort(Array.isArray(frontend) ? frontend : []);
});
Handlebars.registerHelper("stripePublicEnvKey", (frontend) => {
  return getStripePublicEnvKey(Array.isArray(frontend) ? frontend : []);
});
Handlebars.registerHelper("publicEnvKey", (frontend, suffix) => {
  return getPublicEnvKey(Array.isArray(frontend) ? frontend : [], String(suffix));
});
Handlebars.registerHelper("hasReactFrontend", (frontend) => {
  return hasReactFrontend(Array.isArray(frontend) ? frontend : []);
});

// Gemini model used by every AI example template. Keep it on a stable (GA) model:
// https://ai.google.dev/gemini-api/docs/deprecations
const AI_EXAMPLE_MODEL = "gemini-3.5-flash-lite";
Handlebars.registerHelper("aiExampleModel", () => AI_EXAMPLE_MODEL);

// Shared across every web client template (oRPC/tRPC/better-auth) so the
// same-origin URL normalization for Vercel deploys has one source of truth.
const getServerUrlSource = `function getServerUrl(url: string) {
	const normalized = url.endsWith("/") ? url.slice(0, -1) : url;

	if (!normalized.startsWith("/")) {
		return normalized;
	}

	if (typeof window !== "undefined") {
		return \`\${window.location.origin}\${normalized}\`;
	}

	const processEnv = (globalThis as {
		process?: { env?: Record<string, string | undefined> };
	}).process?.env;
	const vercelUrl =
		processEnv?.VERCEL_ENV === "production"
			? (processEnv?.VERCEL_PROJECT_PRODUCTION_URL ?? processEnv?.VERCEL_URL)
			: (processEnv?.VERCEL_URL ?? processEnv?.VERCEL_PROJECT_PRODUCTION_URL);
	if (vercelUrl) {
		const origin = vercelUrl.startsWith("http") ? vercelUrl : \`https://\${vercelUrl}\`;
		return \`\${origin}\${normalized}\`;
	}

	return \`http://localhost:3000\${normalized}\`;
}`;

Handlebars.registerPartial("getServerUrl", getServerUrlSource);
Handlebars.registerPartial("getServerUrlSpaces", getServerUrlSource.replaceAll("\t", "  "));

// Lets the database client load while a fullstack app is being built. It is never connected to.
Handlebars.registerPartial(
  "buildDatabaseUrl",
  `{{#if (eq database "mysql")}}mysql://build:build@localhost:3306/build{{else if (eq database "mongodb")}}mongodb://localhost:27017/build{{else if (eq database "sqlite")}}file:./build.db{{else}}postgresql://build:build@localhost:5432/build{{/if}}`,
);

/** Values only one template needs, on top of the project config. */
export type TemplateVariables = Readonly<Record<string, string | undefined>>;

/** `{{packageScope}}` in templates: `layout.scope`, or `@<projectName>` by default. */
export function processTemplateString(
  content: string,
  context: ProjectConfig,
  variables: TemplateVariables = {},
): string {
  const packageScope = getLayoutPackageScope(context.layout, context.projectName);
  return Handlebars.compile(content)({
    ...context,
    ...variables,
    packageScope,
    sentryWebPackage: () => getSentryWebPackage(context.frontend),
    sentryServerPackage: () => getSentryServerPackage(context),
  });
}

export function isBinaryFile(filePath: string): boolean {
  return isBinaryPath(filePath);
}

export function transformFilename(filename: string): string {
  let result = filename.endsWith(".hbs") ? filename.slice(0, -4) : filename;

  const basename = result.split("/").pop() || result;
  if (basename === "_gitignore") result = result.replace(/_gitignore$/, ".gitignore");
  else if (basename === "_npmrc") result = result.replace(/_npmrc$/, ".npmrc");
  else if (basename === "_dockerignore") result = result.replace(/_dockerignore$/, ".dockerignore");
  else if (basename === "_vercelignore") result = result.replace(/_vercelignore$/, ".vercelignore");

  return result;
}

export function processFileContent(
  filePath: string,
  content: string,
  context: ProjectConfig,
): string {
  if (isBinaryFile(filePath)) return "[Binary file]";

  const originalPath = filePath.endsWith(".hbs") ? filePath : filePath + ".hbs";
  if (filePath !== originalPath || filePath.includes(".hbs")) {
    try {
      return processTemplateString(content, context);
    } catch (error) {
      console.warn(`Template processing failed for ${filePath}:`, error);
      return content;
    }
  }

  return content;
}

export { Handlebars };
