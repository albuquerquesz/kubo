import { hasAnyFrontend, isWebFrontend, OBSERVABILITY_UNSUPPORTED_FRONTENDS } from "./frontend";
import type { DesktopWebFrontend, Observability, ObservabilityProvider } from "./types";

export type ObservabilityMount = "web-browser" | "web-server" | "api-server";

export type ObservabilityCompatibilityIssue =
  | "frontend-unsupported"
  | "requires-web-or-server"
  | "cloudflare-ssr-unsupported";

export type ObservabilityCompatibilityInput = {
  provider: ObservabilityProvider;
  backend?: string;
  frontends?: readonly string[];
  webDeploy?: string;
};

export const OBSERVABILITY_PROVIDER_CAPABILITIES = {
  himetrica: {
    mounts: ["web-browser"],
  },
  sentry: {
    mounts: ["web-browser", "web-server", "api-server"],
  },
} as const satisfies Record<
  ObservabilityProvider,
  {
    mounts: readonly ObservabilityMount[];
  }
>;

export function isObservabilityProvider(value: unknown): value is ObservabilityProvider {
  return typeof value === "string" && Object.hasOwn(OBSERVABILITY_PROVIDER_CAPABILITIES, value);
}

// Providers dropped from the catalog; existing project configs may still list them.
const REMOVED_OBSERVABILITY_PROVIDERS: readonly unknown[] = ["none", "getmonitor"];

export function normalizeObservability(value: unknown): Observability {
  if (value === undefined || value === "none") return [];

  const values = Array.isArray(value) ? value : [value];
  const providers = values.filter((item) => !REMOVED_OBSERVABILITY_PROVIDERS.includes(item));
  const unsupported = providers.filter((item) => !isObservabilityProvider(item));

  if (unsupported.length > 0) {
    throw new Error(`Unsupported observability provider(s): ${unsupported.join(", ")}`);
  }

  return [...new Set(providers.filter(isObservabilityProvider))];
}

/** Web frontends built as static files, so nothing of theirs runs inside a Worker. */
const STATIC_WEB_FRONTENDS: readonly DesktopWebFrontend[] = ["tanstack-router", "solid"];

/** Backends without an API process of their own for a server SDK to run in. */
const BACKENDS_WITHOUT_API_SERVER: readonly string[] = ["self", "convex", "none"];

export function getObservabilityCompatibilityIssue({
  provider,
  backend,
  frontends,
  webDeploy,
}: ObservabilityCompatibilityInput): ObservabilityCompatibilityIssue | null {
  if (frontends && hasAnyFrontend(frontends, OBSERVABILITY_UNSUPPORTED_FRONTENDS)) {
    return "frontend-unsupported";
  }

  // Partial configs (single CLI flags) are judged once the stack is known.
  if (provider !== "sentry" || !backend || !frontends) return null;

  const webFrontend = frontends.find(isWebFrontend);
  if (!webFrontend) {
    return BACKENDS_WITHOUT_API_SERVER.includes(backend) ? "requires-web-or-server" : null;
  }

  // Sentry needs a hand-written Worker entry per SSR framework there, which the generated
  // Alchemy deploys do not have.
  if (webDeploy === "cloudflare" && !STATIC_WEB_FRONTENDS.includes(webFrontend)) {
    return "cloudflare-ssr-unsupported";
  }

  return null;
}
