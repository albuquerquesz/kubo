import { describe, expect, it } from "bun:test";

import { DEFAULT_CONFIG } from "../src/constants";
import { gatherConfig } from "../src/prompts/config-prompts";
import { getAvailableWebDeployments } from "../src/prompts/web-deploy";
import { runWithContextAsync } from "../src/utils/context";

describe("prompts without a compatible option", () => {
  it("skips observability when the frontend supports no provider", async () => {
    const config = await runWithContextAsync({ silent: false }, () =>
      gatherConfig(
        { ...DEFAULT_CONFIG, frontend: ["angular"], api: "orpc", observability: undefined },
        "angular-app",
        "/virtual/angular-app",
        "angular-app",
        { isTTY: true },
      ),
    );

    expect(config.frontend).toEqual(["angular"]);
    expect(config.observability).toEqual([]);
  });

  it("still offers deployments when a flag asked for an unsupported provider", () => {
    expect(getAvailableWebDeployments(["sentry"], "hono", ["angular"])).toContain("none");
    expect(getAvailableWebDeployments(["himetrica"], "hono", ["angular"])).toContain("docker");
  });

  it("keeps hiding Cloudflare for Sentry with an SSR frontend", () => {
    expect(getAvailableWebDeployments(["sentry"], "hono", ["next"])).not.toContain("cloudflare");
  });
});
