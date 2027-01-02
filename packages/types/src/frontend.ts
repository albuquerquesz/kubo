import { FRONTEND_VALUES } from "./schemas";
import type { DesktopWebFrontend, Frontend, NativeFrontend } from "./types";

export type FrontendCapabilities = {
  isWeb: boolean;
  isReact: boolean;
  isNative: boolean;
  publicEnvPrefix: string | null;
};

export const SELF_HOSTED_FRONTENDS = ["next", "tanstack-start", "nuxt", "svelte", "astro"] as const;

export type SelfHostedFrontend = (typeof SELF_HOSTED_FRONTENDS)[number];

export const FRONTEND_CAPABILITIES = {
  "tanstack-router": { isWeb: true, isReact: true, isNative: false, publicEnvPrefix: "VITE_" },
  "react-router": { isWeb: true, isReact: true, isNative: false, publicEnvPrefix: "VITE_" },
  "tanstack-start": { isWeb: true, isReact: true, isNative: false, publicEnvPrefix: "VITE_" },
  next: { isWeb: true, isReact: true, isNative: false, publicEnvPrefix: "NEXT_PUBLIC_" },
  nuxt: { isWeb: true, isReact: false, isNative: false, publicEnvPrefix: "NUXT_PUBLIC_" },
  "native-bare": { isWeb: false, isReact: false, isNative: true, publicEnvPrefix: null },
  "native-uniwind": { isWeb: false, isReact: false, isNative: true, publicEnvPrefix: null },
  "native-unistyles": { isWeb: false, isReact: false, isNative: true, publicEnvPrefix: null },
  svelte: { isWeb: true, isReact: false, isNative: false, publicEnvPrefix: "PUBLIC_" },
  solid: { isWeb: true, isReact: false, isNative: false, publicEnvPrefix: "VITE_" },
  astro: { isWeb: true, isReact: false, isNative: false, publicEnvPrefix: "PUBLIC_" },
  angular: { isWeb: true, isReact: false, isNative: false, publicEnvPrefix: "NG_APP_" },
  none: { isWeb: false, isReact: false, isNative: false, publicEnvPrefix: null },
} as const satisfies Record<Frontend, FrontendCapabilities>;

export const reactWebFrontends = [
  "tanstack-router",
  "react-router",
  "tanstack-start",
  "next",
] as const;

export const CONVEX_BETTER_AUTH_SUPPORTED_FRONTENDS = [
  "tanstack-router",
  "react-router",
  "tanstack-start",
  "next",
  "native-bare",
  "native-uniwind",
  "native-unistyles",
] as const satisfies readonly Frontend[];

export const CONVEX_BETTER_AUTH_INCOMPATIBLE_FRONTENDS = [
  "nuxt",
  "svelte",
  "solid",
  "astro",
  "angular",
] as const satisfies readonly Frontend[];

/** Web frontends without a Convex template. */
export const CONVEX_UNSUPPORTED_FRONTENDS = [
  "solid",
  "astro",
  "angular",
] as const satisfies readonly Frontend[];

/** Web frontends without a template for the AI example. */
export const AI_UNSUPPORTED_FRONTENDS = [
  "solid",
  "astro",
  "angular",
] as const satisfies readonly Frontend[];

/** Web frontends without payment templates yet. */
export const PAYMENTS_UNSUPPORTED_FRONTENDS = ["angular"] as const satisfies readonly Frontend[];

/** Web frontends without observability templates yet. */
export const OBSERVABILITY_UNSUPPORTED_FRONTENDS = [
  "angular",
] as const satisfies readonly Frontend[];

/** Node.js versions the Angular CLI runs on. */
export const ANGULAR_NODE_RANGE = "^22.22.3 || ^24.15.0 || >=26.0.0";

const publicEnvFrontendPriority = ["next", "nuxt", "svelte", "astro", "angular"] as const;

export function isFrontend(value: unknown): value is Frontend {
  if (typeof value !== "string") return false;
  return FRONTEND_VALUES.some((frontend) => frontend === value);
}

export function isWebFrontend(value: unknown): value is DesktopWebFrontend {
  return typeof value === "string" && isFrontend(value) && FRONTEND_CAPABILITIES[value].isWeb;
}

export function isNativeFrontend(value: unknown): value is Exclude<NativeFrontend, "none"> {
  return typeof value === "string" && isFrontend(value) && FRONTEND_CAPABILITIES[value].isNative;
}

export function isSelfHostedFrontend(value: unknown): value is SelfHostedFrontend {
  return typeof value === "string" && SELF_HOSTED_FRONTENDS.some((frontend) => frontend === value);
}

export function getSelfHostedFrontend(
  frontends: readonly string[],
): SelfHostedFrontend | undefined {
  return frontends.find(isSelfHostedFrontend);
}

export function hasWebFrontend(frontends: readonly string[]): boolean {
  return frontends.some(
    (frontend) => isFrontend(frontend) && FRONTEND_CAPABILITIES[frontend].isWeb,
  );
}

export function hasReactFrontend(frontends: readonly string[]): boolean {
  return frontends.some(
    (frontend) => isFrontend(frontend) && FRONTEND_CAPABILITIES[frontend].isReact,
  );
}

export function hasNativeFrontend(frontends: readonly string[]): boolean {
  return frontends.some(
    (frontend) => isFrontend(frontend) && FRONTEND_CAPABILITIES[frontend].isNative,
  );
}

export function hasAnyFrontend(
  frontends: readonly string[],
  candidates: readonly string[],
): boolean {
  return frontends.some((frontend) => candidates.includes(frontend));
}

export function findFrontend(
  frontends: readonly string[],
  candidates: readonly string[],
): string | undefined {
  return frontends.find((frontend) => candidates.includes(frontend));
}

export function getPublicEnvKey(frontends: readonly string[], suffix: string): string {
  const prioritizedFrontend = publicEnvFrontendPriority.find((frontend) =>
    frontends.includes(frontend),
  );
  const prefix = prioritizedFrontend
    ? FRONTEND_CAPABILITIES[prioritizedFrontend].publicEnvPrefix
    : "VITE_";

  return `${prefix}${suffix}`;
}
