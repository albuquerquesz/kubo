import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";

import { MCP_AGENT_COMMAND } from "../src/lib/mcp-command";

describe("agent MCP command", () => {
  test("is the same command the docs teach", () => {
    const docs = readFileSync(path.join(process.cwd(), "content/docs/index.mdx"), "utf8");
    expect(docs).toContain(MCP_AGENT_COMMAND);
  });

  test("connects the kubojs MCP server through add-mcp", () => {
    expect(MCP_AGENT_COMMAND).toBe('npx -y add-mcp@latest "npx -y create-kubojs@latest mcp"');
  });
});
