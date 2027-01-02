import { describe, expect, test } from "bun:test";

import {
  BACKEND_CAPABILITIES,
  BackendSchema,
  ObservabilityProviderSchema,
  backendAllowsAiExample,
  backendAllowsApi,
  backendAllowsOnlyNoneApi,
  getBackendCompatibilityIssue,
  CommunicationProviderSchema,
  getCommunicationCompatibilityIssue,
  normalizeCommunication,
  normalizeObservability,
  isBackend,
  isCommunicationProvider,
  isObservabilityProvider,
  type BackendCompatibilityInput,
} from "../src/index.ts";

describe("communication compatibility issues", () => {
  test("requires a backend for MillionSend and supports Workers", () => {
    expect(getCommunicationCompatibilityIssue({ provider: "millionsend", backend: "none" })).toBe(
      "requires-backend",
    );
    expect(
      getCommunicationCompatibilityIssue({
        provider: "millionsend",
        backend: "hono",
        runtime: "workers",
        serverDeploy: "cloudflare",
      }),
    ).toBeNull();
  });

  test("none or unknown provider yields no issue", () => {
    expect(getCommunicationCompatibilityIssue({ provider: "none", backend: "none" })).toBeNull();
    expect(getCommunicationCompatibilityIssue({ provider: undefined })).toBeNull();
    expect(getCommunicationCompatibilityIssue({ provider: "smtp" })).toBeNull();
  });

  test("every provider requires a server backend", () => {
    expect(getCommunicationCompatibilityIssue({ provider: "resend", backend: "none" })).toBe(
      "requires-backend",
    );
    expect(getCommunicationCompatibilityIssue({ provider: "notifique" })).toBeNull();
    expect(getCommunicationCompatibilityIssue({ provider: "arara", backend: "none" })).toBe(
      "requires-backend",
    );
    expect(getCommunicationCompatibilityIssue({ provider: "resend", backend: "hono" })).toBeNull();
  });

  test("AraraHQ rejects workers unless Convex owns the runtime", () => {
    expect(
      getCommunicationCompatibilityIssue({
        provider: "arara",
        backend: "hono",
        runtime: "workers",
      }),
    ).toBe("workers-unsupported");
    expect(
      getCommunicationCompatibilityIssue({
        provider: "arara",
        backend: "hono",
        serverDeploy: "cloudflare",
      }),
    ).toBe("workers-unsupported");
    expect(
      getCommunicationCompatibilityIssue({
        provider: "arara",
        backend: "convex",
        runtime: "workers",
      }),
    ).toBeNull();
    expect(
      getCommunicationCompatibilityIssue({
        provider: "resend",
        backend: "hono",
        runtime: "workers",
      }),
    ).toBeNull();
  });

  test("unset backend still reports the Workers restriction", () => {
    expect(getCommunicationCompatibilityIssue({ provider: "arara", runtime: "workers" })).toBe(
      "workers-unsupported",
    );
    expect(
      getCommunicationCompatibilityIssue({ provider: "resend", runtime: "workers" }),
    ).toBeNull();
  });

  test.each(["resend", "notifique", "arara", "millionsend"])(
    "allows %s in Convex Node Actions",
    (provider) => {
      expect(
        getCommunicationCompatibilityIssue({
          provider,
          backend: "convex",
          runtime: "workers",
          serverDeploy: "cloudflare",
        }),
      ).toBeNull();
    },
  );
});

describe("normalizeCommunication", () => {
  test("none and undefined become an empty selection", () => {
    expect(normalizeCommunication(undefined)).toEqual([]);
    expect(normalizeCommunication("none")).toEqual([]);
  });

  test("accepts a single provider or a unique array", () => {
    expect(normalizeCommunication("resend")).toEqual(["resend"]);
    expect(normalizeCommunication(["notifique", "resend", "notifique"])).toEqual([
      "notifique",
      "resend",
    ]);
  });

  test("unknown providers fail at the type boundary", () => {
    expect(() => normalizeCommunication("smtp")).toThrow(/Unsupported communication provider/);
  });

  test("normalizes every schema provider without dropping a selection", () => {
    for (const provider of CommunicationProviderSchema.options) {
      expect(normalizeCommunication(provider)).toEqual([provider]);
    }
    expect(normalizeCommunication(["none", "arara", "none"])).toEqual(["arara"]);
    expect(normalizeCommunication([])).toEqual([]);
  });

  test.each([[null], [123], [{}], [["resend", "unknown"]]])("rejects invalid input %j", (value) => {
    expect(() => normalizeCommunication(value)).toThrow(/Unsupported communication provider/);
  });
});

describe("normalizeObservability", () => {
  test("none and undefined become an empty selection", () => {
    expect(normalizeObservability(undefined)).toEqual([]);
    expect(normalizeObservability("none")).toEqual([]);
  });

  test("accepts a single provider or a unique array", () => {
    expect(normalizeObservability("himetrica")).toEqual(["himetrica"]);
    expect(normalizeObservability(["himetrica", "himetrica"])).toEqual(["himetrica"]);
  });

  test("drops the removed GetMonitor provider from legacy configs", () => {
    expect(normalizeObservability("getmonitor")).toEqual([]);
    expect(normalizeObservability(["getmonitor", "himetrica"])).toEqual(["himetrica"]);
  });

  test("unknown providers fail at the type boundary", () => {
    expect(() => normalizeObservability("datadog")).toThrow(/Unsupported observability provider/);
  });

  test("normalizes every schema provider without dropping a selection", () => {
    for (const provider of ObservabilityProviderSchema.options) {
      expect(normalizeObservability(provider)).toEqual([provider]);
    }
    expect(normalizeObservability(["none", "himetrica", "none"])).toEqual(["himetrica"]);
    expect(normalizeObservability(["himetrica", "sentry"])).toEqual(["himetrica", "sentry"]);
    expect(normalizeObservability([])).toEqual([]);
  });

  test.each([[null], [123], [{}], [["himetrica", "unknown"]]])(
    "rejects invalid input %j",
    (value) => {
      expect(() => normalizeObservability(value)).toThrow(/Unsupported observability provider/);
    },
  );
});

describe("backend compatibility issues", () => {
  test("NestJS allow-list is none-only for APIs and rejects AI", () => {
    expect(backendAllowsOnlyNoneApi("nestjs")).toBe(true);
    expect(backendAllowsOnlyNoneApi("hono")).toBe(false);
    expect(backendAllowsAiExample("nestjs")).toBe(false);
    expect(backendAllowsAiExample("hono")).toBe(true);
    expect(BACKEND_CAPABILITIES.nestjs.kind).toBe("hosted-server");
  });

  test("NestJS reports the first violated restriction", () => {
    expect(getBackendCompatibilityIssue({ backend: "nestjs", api: "trpc" })).toBe(
      "api-unsupported",
    );
    expect(getBackendCompatibilityIssue({ backend: "nestjs", api: "none" })).toBeNull();
    expect(getBackendCompatibilityIssue({ backend: "nestjs", api: "none", auth: "clerk" })).toBe(
      "auth-unsupported",
    );
    expect(
      getBackendCompatibilityIssue({
        backend: "nestjs",
        api: "none",
        database: "sqlite",
      }),
    ).toBe("database-unsupported");
    expect(getBackendCompatibilityIssue({ backend: "nestjs", api: "none", orm: "drizzle" })).toBe(
      "orm-unsupported",
    );
    expect(
      getBackendCompatibilityIssue({
        backend: "nestjs",
        api: "none",
        examples: ["ai"],
      }),
    ).toBe("example-ai-unsupported");
    expect(
      getBackendCompatibilityIssue({
        backend: "nestjs",
        api: "none",
        payments: ["stripe"],
      }),
    ).toBe("payments-unsupported");
  });

  test("hosted servers that allow tRPC do not emit NestJS issues", () => {
    expect(getBackendCompatibilityIssue({ backend: "hono", api: "trpc" })).toBeNull();
    expect(getBackendCompatibilityIssue({ backend: "hono", api: "orval" })).toBeNull();
    expect(getBackendCompatibilityIssue({ backend: "express", api: "orval" })).toBe(
      "api-unsupported",
    );
  });

  test("reports the earliest violation when several restrictions fail", () => {
    const input: BackendCompatibilityInput = {
      backend: "nestjs",
      api: "trpc",
      auth: "clerk",
      database: "sqlite",
      orm: "drizzle",
      examples: ["ai"],
      payments: ["stripe"],
    };
    expect(getBackendCompatibilityIssue(input)).toBe("api-unsupported");
    input.api = "none";
    expect(getBackendCompatibilityIssue(input)).toBe("auth-unsupported");
    input.auth = "none";
    expect(getBackendCompatibilityIssue(input)).toBe("database-unsupported");
    input.database = "postgres";
    expect(getBackendCompatibilityIssue(input)).toBe("orm-unsupported");
    input.orm = "prisma";
    expect(getBackendCompatibilityIssue(input)).toBe("example-ai-unsupported");
    input.examples = [];
    expect(getBackendCompatibilityIssue(input)).toBe("payments-unsupported");
    input.payments = [];
    expect(getBackendCompatibilityIssue(input)).toBeNull();
  });

  test("only Hono supports Orval and only NestJS/none disallow AI", () => {
    for (const backend of BackendSchema.options) {
      expect(backendAllowsApi(backend, "orval")).toBe(backend === "hono");
      expect(backendAllowsAiExample(backend)).toBe(!["nestjs", "none"].includes(backend));
    }
    expect(backendAllowsApi(undefined, "orval")).toBe(false);
    expect(backendAllowsAiExample(undefined)).toBe(true);
    expect(backendAllowsOnlyNoneApi(undefined)).toBe(false);
  });

  test("unset NestJS fields are not violations", () => {
    expect(getBackendCompatibilityIssue({ backend: "nestjs" })).toBeNull();
    expect(getBackendCompatibilityIssue({ backend: "nestjs", api: "trpc" })).toBe(
      "api-unsupported",
    );
  });
});

describe("catalog input guards", () => {
  test.each([undefined, null, "unknown", "constructor", "toString", "__proto__"])(
    "ignores non-provider keys %j",
    (value) => {
      expect(isBackend(value)).toBe(false);
      expect(isCommunicationProvider(value)).toBe(false);
      expect(isObservabilityProvider(value)).toBe(false);
      if (typeof value === "string") {
        expect(getBackendCompatibilityIssue({ backend: value })).toBeNull();
        expect(backendAllowsOnlyNoneApi(value)).toBe(false);
        expect(getCommunicationCompatibilityIssue({ provider: value })).toBeNull();
      }
    },
  );
});
