import { describe, expect, it } from "bun:test";

import { getAngularNodeWarning, supportsAngular } from "../src/utils/angular-node";

describe("Node.js version for Angular", () => {
  it.each(["v22.22.3", "22.23.0", "v24.15.0", "v26.0.0", "v27.1.0"])("accepts %s", (version) => {
    expect(supportsAngular(version)).toBe(true);
    expect(getAngularNodeWarning(version)).toBe("");
  });

  it.each(["v20.19.0", "v22.22.2", "v22.9.0", "v23.11.0", "v24.14.1", "v25.9.0"])(
    "warns about %s",
    (version) => {
      expect(supportsAngular(version)).toBe(false);
      expect(getAngularNodeWarning(version)).toContain(`found ${version}`);
    },
  );

  it("warns when Node.js is missing", () => {
    expect(getAngularNodeWarning(null)).toContain("no Node.js found");
  });
});
