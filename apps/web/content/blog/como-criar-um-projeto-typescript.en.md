# How to create a TypeScript project with Kubo

Meta description (150 caracteres): The command that creates a TypeScript project with Kubo, the stack --yes uses, and what the CLI does not do.

Slug: /article/como-criar-um-projeto-typescript
Publication date: 2026-11-29

## The short answer

Kubo is an open-source CLI that creates a new TypeScript project. You do not install it globally. With Node.js 20 or newer, the command is `npm create kubojs@latest`. The same works with pnpm and bun.

The command asks for frontend, backend, database, ORM, API, auth, and addons. Pass `--yes` and it skips the questions and uses the default configuration in the code.

## What you need first

Node.js 20 or newer. The docs recommend the LTS release. Git is optional: the `--yes` default initializes a repository, and `--no-git` turns that off. Bun is required only if you want Bun as the package manager or as the server runtime.

## Three ways to start

Any of these opens the flow:

```bash
npm create kubojs@latest
pnpm create kubojs@latest
bun create kubojs@latest
```

To skip the prompts:

```bash
npm create kubojs@latest -- --yes
```

On the web, the same choices are at [kubojs.dev/new](https://kubojs.dev/new). The terminal opens that builder with `npm create kubojs@latest builder`.

## What --yes selects

The default lives in the CLI source, in `DEFAULT_CONFIG_BASE`. `--yes` applies this:

| Piece         | Default                    |
| ------------- | -------------------------- |
| Frontend      | TanStack Router            |
| Backend       | Hono                       |
| Runtime       | Bun                        |
| Database      | SQLite                     |
| ORM           | Drizzle                    |
| API           | tRPC                       |
| Auth          | Better Auth                |
| Addon         | Turborepo                  |
| Communication | AraraHQ                    |
| Folder        | my-kubo-app                |
| Git           | initializes the repository |
| Dependencies  | installs them              |

The package manager is whichever one you used to run the command. Without `--yes`, the CLI asks and rejects a combination it does not support. It does not pick a stack for you.

AraraHQ is the default communication piece: WhatsApp messaging through the official Node SDK. You can change it in the prompt when you are not using `--yes`.

## What the CLI does not do

It creates a new project. It does not convert a repository you already have. For a project Kubo already generated, `kubojs add` adds an addon.

`create` can send telemetry: the stack choices, the result, the source, and a random `install_id`. It does not send the project name, path, file contents, secrets, or IP. Turn it off with `KUBO_TELEMETRY_DISABLED=1` or `DO_NOT_TRACK=1`.

## How an agent creates the project

A coding agent connects to Kubo's MCP with one command:

```bash
npx -y add-mcp@latest "npx -y create-kubojs@latest mcp"
```

Then you describe the stack. The agent builds only what you asked for, inside the combinations the CLI accepts. The choice stays yours.

## Questions

### Do I install Kubo globally?

No. Use `npm create kubojs@latest`, `pnpm create kubojs@latest`, or `bun create kubojs@latest`.

### Which Node.js version?

Node.js 20 or newer. The docs recommend LTS.

### Can I run it inside a project I already have?

No. The CLI creates a new project. `kubojs add` only adds an addon to a project Kubo already generated.

### Does --yes pick the best stack?

No. It applies the default in the code: TanStack Router, Hono, Bun, SQLite, Drizzle, tRPC, Better Auth, Turborepo, and AraraHQ. Without `--yes`, you answer the prompts.

### How do I turn telemetry off?

Set `KUBO_TELEMETRY_DISABLED=1` or `DO_NOT_TRACK=1` on the command, or export the variable in your shell so it stays on.
