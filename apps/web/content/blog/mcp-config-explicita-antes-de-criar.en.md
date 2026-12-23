# Creating a project over MCP: the agent has to decide everything before creating

Summary and meta description (139 characters): How a coding agent creates a Kubo project over MCP: plan first, state every stack choice and run the dependency install as a separate step.

Slug: mcp-config-explicita-antes-de-criar
Publication date: 2026-12-14

## When the agent creates the project on its own

You describe what you want, the agent connects a tool over MCP and the project shows up on disk. For that to work well, the tool cannot depend on a back and forth of questions in the terminal. Everything has to arrive at once.

That is how Kubo behaves when it runs as an MCP server. The documentation shows the command to connect your agent:

```bash
npx -y add-mcp@latest "npx -y create-kubojs@latest mcp"
```

## The tools the agent gets

The server exposes six tools:

- `bts_get_stack_guidance`, to guide the agent when the request is ambiguous;
- `bts_get_schema`, to learn the exact shape of the input;
- `bts_plan_project`, to plan before creating;
- `bts_create_project`, to create;
- `bts_plan_addons` and `bts_add_addons`, to plan and add addons to a project.

## Plan before you create

The flow recommended in the documentation has a simple order: remove the ambiguity, ask for the schema, build a complete configuration, call `bts_plan_project` and only then `bts_create_project`. With addons the logic is the same: `bts_plan_addons` before `bts_add_addons`.

Planning first costs little and avoids creating a folder with a combination that does not fit together.

## A complete config, no gaps to fill

When creating, the tools expect a complete and explicit configuration, not a partial request. The agent states frontend, backend, runtime, database, ORM, API, auth, payments, addons, examples, database setup, deploy, git, package manager and install.

A few rules from the documentation show the spirit:

- `addons` and `examples` are explicit lists, with `[]` when nothing was asked for;
- `dbSetup`, `webDeploy` and `serverDeploy` need an answer, even if it is `none`;
- if the request is still ambiguous after reading the guidance, the agent resolves it before planning.

## Why the install stays out

Over MCP, the recommendation is to create with `install: false`. The reason is in the documentation: installing dependencies can exceed the time limit of common MCP clients. After the scaffold, you run `npm install`, `pnpm install` or `bun install` as a separate step.

## Takeaway

A tool built for agents picks clarity over convenience: everything explicit, a plan before the action and long steps outside the call. That design also helps whoever reads the configuration later, because every decision is written down.

Kubo is free and open source. To build your stack, the starting point is the Stack Builder.
