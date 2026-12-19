import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

import { ServerDeploySchema, WebDeploySchema } from "@kubojs/types";

const doc = (path: string) =>
  readFileSync(new URL(`../content/docs/${path}`, import.meta.url), "utf8");

/** O corpo de uma seção `### <heading>` de options.mdx, até o próximo título. */
function section(source: string, heading: string): string {
  const start = source.indexOf(heading);
  expect(start).toBeGreaterThanOrEqual(0);
  const rest = source.slice(start + heading.length);
  const end = rest.search(/\n#{2,3} /);
  return end === -1 ? rest : rest.slice(0, end);
}

const cases = [
  { flag: "--web-deploy", heading: "### `--web-deploy <setup>`", values: WebDeploySchema.options },
  {
    flag: "--server-deploy",
    heading: "### `--server-deploy <setup>`",
    values: ServerDeploySchema.options,
  },
] as const;

describe("deploy options in the docs match the schemas", () => {
  const index = doc("cli/index.mdx");
  const options = doc("cli/options.mdx");

  for (const { flag, heading, values } of cases) {
    test.each(values)(`${flag} lists \`%s\` in cli/index.mdx and cli/options.mdx`, (value) => {
      const line = index.split("\n").find((l) => l.startsWith(`- \`${flag} <setup>\``)) ?? "";
      expect(line).toContain(`\`${value}\``);
      expect(section(options, heading)).toContain(`- \`${value}\``);
    });
  }
});
