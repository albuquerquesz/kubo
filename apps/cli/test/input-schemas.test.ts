import { describe, expect, it } from "bun:test";

import {
  AddInputSchema,
  CommunicationSchema,
  KubojsConfigFileSchema,
  CLIInputSchema,
  CreateInputSchema,
  ObservabilitySchema,
} from "../../../packages/types/src/schemas";
import { getSchemaResult, SchemaNameSchema } from "../src/index";

describe("Input schemas", () => {
  it("rejects the removed GetMonitor observability provider", () => {
    expect(ObservabilitySchema.safeParse("himetrica").success).toBe(true);
    expect(ObservabilitySchema.safeParse("sentry").success).toBe(true);
    expect(ObservabilitySchema.safeParse(["himetrica", "sentry"]).success).toBe(true);
    expect(ObservabilitySchema.safeParse("getmonitor").success).toBe(false);
    expect(
      CreateInputSchema.safeParse({ projectName: "app", observability: "getmonitor" }).success,
    ).toBe(false);
  });

  it("accepts Stripe as a payments provider", () => {
    expect(CreateInputSchema.safeParse({ projectName: "app", payments: "stripe" }).success).toBe(
      true,
    );
  });

  it("normalizes legacy and multiple payment inputs to a unique array", () => {
    expect(CreateInputSchema.parse({ projectName: "app", payments: "stripe" }).payments).toEqual([
      "stripe",
    ]);
    expect(
      CreateInputSchema.safeParse({
        projectName: "app",
        payments: ["abacatepay", "stripe", "abacatepay"],
      }).success,
    ).toBe(false);
    expect(
      CreateInputSchema.parse({ projectName: "app", payments: ["abacatepay", "stripe"] }).payments,
    ).toEqual(["abacatepay", "stripe"]);
    expect(CreateInputSchema.parse({ projectName: "app", payments: "none" }).payments).toEqual([]);
  });

  it("accepts Resend and Notifique as communication providers", () => {
    expect(CommunicationSchema.parse("resend")).toEqual(["resend"]);
    expect(CommunicationSchema.parse("notifique")).toEqual(["notifique"]);
    expect(CommunicationSchema.parse("none")).toEqual([]);
    expect(CommunicationSchema.parse(undefined)).toEqual([]);
    expect(CommunicationSchema.parse(["resend", "notifique"])).toEqual(["resend", "notifique"]);
    expect(
      CreateInputSchema.safeParse({ projectName: "app", communication: "resend" }).success,
    ).toBe(true);
    expect(
      CreateInputSchema.safeParse({ projectName: "app", communication: "notifique" }).success,
    ).toBe(true);
  });

  it("rejects conflicting manualDb and dbSetupOptions.mode inputs", () => {
    const result = CreateInputSchema.safeParse({
      projectName: "app",
      manualDb: true,
      dbSetupOptions: { mode: "manual" },
    });

    expect(result.success).toBe(false);
  });

  it("rejects conflicting task-runner addon combinations", () => {
    const conflictingAddonPairs = [["turborepo", "vite-plus"]];

    for (const addons of conflictingAddonPairs) {
      const result = AddInputSchema.safeParse({ addons });

      expect(result.success).toBe(false);
    }
  });

  it("rejects unknown keys in JSON-first create input", () => {
    const result = CreateInputSchema.safeParse({
      projectName: "app",
      pakageManager: "bun",
    });

    expect(result.success).toBe(false);
  });

  it("rejects unknown keys in kubojs.jsonrc config payloads", () => {
    const result = KubojsConfigFileSchema.safeParse({
      version: "0.0.0",
      createdAt: new Date(0).toISOString(),
      projectName: "app",
      database: "sqlite",
      orm: "drizzle",
      backend: "hono",
      runtime: "bun",
      frontend: ["tanstack-router"],
      addons: ["none"],
      examples: ["none"],
      auth: "none",
      payments: "none",
      packageManager: "bun",
      dbSetup: "none",
      api: "trpc",
      webDeploy: "none",
      serverDeploy: "none",
      unexpected: true,
    });

    expect(result.success).toBe(false);
  });

  it("rejects unknown nested addon option keys", () => {
    const result = CreateInputSchema.safeParse({
      projectName: "app",
      addonOptions: {
        skills: {
          agent: ["cursor"],
        },
      },
    });

    expect(result.success).toBe(false);
  });

  it("rejects unknown nested db setup option keys", () => {
    const result = CreateInputSchema.safeParse({
      projectName: "app",
      dbSetupOptions: {
        neon: {
          region: "aws-us-east-1",
        },
      },
    });

    expect(result.success).toBe(false);
  });

  it("accepts the evlog agent skills source in addon options", () => {
    const result = CreateInputSchema.safeParse({
      projectName: "app",
      addonOptions: {
        skills: {
          selections: [
            {
              source: "https://www.evlog.dev",
              skills: ["review-logging-patterns", "analyze-logs"],
            },
          ],
        },
      },
    });

    expect(result.success).toBe(true);
  });

  it("allows CLI input parsing on top of the refined create schema", () => {
    const result = CLIInputSchema.safeParse({
      projectDirectory: ".",
      projectName: "app",
      addons: ["biome"],
    });

    expect(result.success).toBe(true);
  });

  it("accepts abacatepay as a payments provider", () => {
    const result = CreateInputSchema.safeParse({
      projectName: "app",
      backend: "hono",
      runtime: "bun",
      database: "postgres",
      orm: "drizzle",
      auth: "better-auth",
      payments: "abacatepay",
      api: "trpc",
      frontend: ["next"],
      addons: ["none"],
      examples: ["none"],
      dbSetup: "none",
      webDeploy: "none",
      serverDeploy: "none",
    });

    expect(result.success).toBe(true);
  });

  it("imports the MCP module without schema-construction crashes", async () => {
    const module = await import("../src/mcp");

    expect(typeof module.createBtsMcpServer).toBe("function");
  });

  it("exposes the kubojs config file JSON schema by name", () => {
    const schemaName = SchemaNameSchema.safeParse("kubojsConfigFile");

    expect(schemaName.success).toBe(true);
    expect(getSchemaResult("kubojsConfigFile")).toMatchObject({
      type: "object",
    });
  });
});
