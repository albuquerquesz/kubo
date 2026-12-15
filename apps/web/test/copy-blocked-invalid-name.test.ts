import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import CopyInstallCommandButton from "../src/app/(home)/_components/copy-install-command-button";
import { validateProjectName } from "../src/app/(home)/new/_components/utils";

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");

// Mirrors how the builder wires the button: disabled exactly when the name has an error.
function builderButton(name: string) {
  const projectNameError = validateProjectName(name);
  return renderToStaticMarkup(
    createElement(CopyInstallCommandButton, {
      command: `bun create kubojs@latest ${name}`,
      disabled: projectNameError !== undefined,
    }),
  );
}

describe("copy command with an invalid project name", () => {
  test.each(["My-App!!", ""])("blocks copying for %p", (name) => {
    expect(builderButton(name)).toMatch(/<button[^>]*\sdisabled=""/);
  });

  test("a valid name stays enabled", () => {
    expect(builderButton("my-app")).not.toMatch(/<button[^>]*\sdisabled=""/);
  });

  test("the builder and the share dialog use the same validation", () => {
    expect(read("app/(home)/new/_components/stack-builder/index.tsx")).toContain(
      "disabled={projectNameError !== undefined}",
    );
    const share = read("components/ui/share-dialog.tsx");
    expect(share).toContain("validateProjectName(stackState.projectName)");
    expect(share).toContain("disabled={commandBlocked}");
  });

  test("the validation rules did not change", () => {
    expect(validateProjectName("My-App!!")).toBeDefined();
    expect(validateProjectName("")).toBeDefined();
    expect(validateProjectName("my-app")).toBeUndefined();
  });
});
