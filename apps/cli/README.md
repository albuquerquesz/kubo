# Create kubojs CLI

A modern CLI tool for scaffolding end-to-end type-safe TypeScript projects with best practices and customizable configurations

## Quick Start

Run without installing globally:

```bash
# Using bun (recommended)
bun create kubojs@latest

# Using pnpm
pnpm create kubojs@latest

# Using npm
npx create-kubojs@latest
```

Follow the prompts to configure your project or use the `--yes` flag for defaults.

## Features

| Category                 | Options                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **TypeScript**           | End-to-end type safety across all parts of your application                                                                                                                                                                                                                                                                                                          |
| **Frontend**             | • React with TanStack Router<br>• React with React Router<br>• React with TanStack Start (SSR)<br>• Next.js<br>• SvelteKit<br>• Nuxt (Vue)<br>• SolidJS<br>• Astro<br>• Angular<br>• React Native bare Expo<br>• React Native with NativeWind (via Expo)<br>• React Native with Unistyles (via Expo)<br>• None                                                       |
| **Backend**              | • Hono<br>• Express<br>• Elysia<br>• Fastify<br>• NestJS<br>• Self (fullstack inside the web app)<br>• Convex<br>• None                                                                                                                                                                                                                                              |
| **API Layer**            | • tRPC (type-safe APIs)<br>• oRPC (OpenAPI-compatible type-safe APIs)<br>• Orval (OpenAPI REST APIs with generated handlers or Fetch clients)<br>• None                                                                                                                                                                                                              |
| **Runtime**              | • Bun<br>• Node.js<br>• Cloudflare Workers<br>• None                                                                                                                                                                                                                                                                                                                 |
| **Database**             | • SQLite<br>• PostgreSQL<br>• MySQL<br>• MongoDB<br>• None                                                                                                                                                                                                                                                                                                           |
| **ORM**                  | • Drizzle (TypeScript-first)<br>• Prisma (feature-rich)<br>• Mongoose (for MongoDB)<br>• None                                                                                                                                                                                                                                                                        |
| **Database Setup**       | • Turso (SQLite)<br>• Cloudflare D1 (SQLite)<br>• Neon (PostgreSQL)<br>• Supabase (PostgreSQL)<br>• Prisma Postgres<br>• MongoDB Atlas<br>• None (manual setup)                                                                                                                                                                                                      |
| **Authentication**       | • Better Auth<br>• Clerk                                                                                                                                                                                                                                                                                                                                             |
| **Styling**              | Tailwind CSS with a shared shadcn/ui package for React web apps                                                                                                                                                                                                                                                                                                      |
| **Addons**               | • PWA support<br>• Tauri (desktop applications)<br>• Electrobun (lightweight desktop shell)<br>• Biome or Oxlint (linting and formatting)<br>• Lefthook, Husky (Git hooks)<br>• S3-compatible Storage (AWS S3, Cloudflare R2, MinIO, Backblaze)<br>• MCP, Skills (agent tooling)<br>• OpenTUI (terminal interfaces)<br>• Turborepo or Vite+ (monorepo orchestration) |
| **Testing**              | • Vitest (unit tests)<br>• Playwright (end-to-end tests, requires a web frontend)                                                                                                                                                                                                                                                                                    |
| **Examples**             | • Todo app<br>• AI Chat interface (using Vercel AI SDK)                                                                                                                                                                                                                                                                                                              |
| **Developer Experience** | • Automatic Git initialization<br>• Package manager choice (npm, pnpm, bun)<br>• Automatic dependency installation                                                                                                                                                                                                                                                   |

## Usage

```bash
Usage: kubojs [project-directory] [options]

Options:
  -V, --version                   Output the version number
  -y, --yes                       Use default configuration
  --template <type>               Use a template (mern, pern, t3, uniwind, none)
  --database <type>               Database type (none, sqlite, postgres, mysql, mongodb)
  --orm <type>                    ORM type (none, drizzle, prisma, mongoose)
  --dry-run                       Validate configuration without writing files
  --auth <provider>               Authentication (better-auth, clerk, none)
  --payments <provider>           Payments provider (abacatepay, stripe, none)
  --observability <providers...>  Observability providers (himetrica, sentry, none)
  --frontend <types...>           Frontend types (tanstack-router, react-router, tanstack-start, next, nuxt, svelte, solid, astro, angular, native-bare, native-uniwind, native-unistyles, none)
  --addons <types...>             Additional addons (pwa, tauri, electrobun, biome, lefthook, husky, mcp, turborepo, vite-plus, oxlint, opentui, skills, s3-storage, none)
  --examples <types...>           Examples to include (todo, ai, none)
  --testing <types...>            Testing tools (vitest, playwright, none)
  --git                           Initialize git repository
  --no-git                        Skip git initialization
  --package-manager <pm>          Package manager (npm, pnpm, bun)
  --install                       Install dependencies
  --no-install                    Skip installing dependencies
  --db-setup <setup>              Database setup (turso, d1, neon, supabase, prisma-postgres, planetscale, mongodb-atlas, docker, none)
  --web-deploy <setup>            Web deployment (cloudflare, docker, vercel, none)
  --server-deploy <setup>         Server deployment (cloudflare, docker, vercel, none)
  --backend <framework>           Backend framework (hono, express, fastify, elysia, nestjs, convex, self, none)
  --runtime <runtime>             Runtime (bun, node, workers, none)
  --api <type>                    API type (trpc, orpc, orval, none)
  --directory-conflict <strategy> Directory strategy (merge, overwrite, increment, error)
  --manual-db                     Skip automatic database setup prompts
  -h, --help                      Display help
```

### Agent-Focused Commands

```bash
# Raw JSON payload input (agent-friendly)
kubojs create-json --input '{"projectName":"my-app","yes":true,"dryRun":true}'
kubojs add-json --input '{"projectDir":"./my-app","addons":["wxt"],"addonOptions":{"wxt":{"template":"react"}}}'
kubojs create-json --input '{"projectName":"db-app","database":"postgres","orm":"drizzle","dbSetup":"neon","dbSetupOptions":{"mode":"manual"}}'

# Runtime schema/introspection output
kubojs schema --name all
kubojs schema --name createInput
kubojs schema --name addInput
kubojs schema --name addonOptions
kubojs schema --name dbSetupOptions
kubojs schema --name cli

# Local stdio MCP server
npx create-kubojs@latest mcp
```

To install kubojs into supported agent configs with `add-mcp` and avoid relying on a global CLI install:

```bash
npx -y add-mcp@latest "npx -y create-kubojs@latest mcp"
```

When you scaffold with the `mcp` addon, kubojs itself can also be installed into supported agent configs through `add-mcp` using a package runner command instead of assuming a global CLI install. For Bun projects, the generated config uses the equivalent `bunx create-kubojs@latest mcp` server command inside `add-mcp`.

For MCP project creation, prefer `install: false`. Long dependency installs can exceed common MCP client request timeouts, so the safest flow is to scaffold first and run your package manager install command afterward in the project directory.

## Telemetry

This CLI collects anonymous usage data to help improve the tool. Each `create` run (except `--dry-run`) sends one event with:

- Selected stack options (only when the project is created)
- Outcome (`success`, `failure`, `cancelled`), duration and, on failure, the error class name (never the message)
- How the CLI was invoked (`cli`, `json`, `mcp`, `api`) and how the stack was chosen (`interactive`, `flags`, `yes`, `template`)
- CLI version, Node.js version, platform, whether it runs in CI, and the coding agent detected from environment markers (e.g. `claude-code`, `cursor`, `codex`)
- A random anonymous install ID stored in the kubojs config directory (`telemetry.json`), used to count unique installs

Project names, paths, file contents, error messages and environment variable values are never sent. See https://kubojs.dev/docs/analytics.

### Disabling Telemetry

```bash
# Disable telemetry for a single run
KUBO_TELEMETRY_DISABLED=1 npx create-kubojs@latest

# DO_NOT_TRACK is also honored
DO_NOT_TRACK=1 npx create-kubojs@latest

# Disable telemetry globally in your shell profile (.bashrc, .zshrc, etc.)
export KUBO_TELEMETRY_DISABLED=1
```

The legacy `BTS_TELEMETRY_DISABLED=1` variable still works.

## Examples

Create a project with default configuration:

```bash
npx create-kubojs@latest --yes
```

Validate a command without writing files:

```bash
npx create-kubojs@latest --yes --dry-run
```

Create a project with specific options:

```bash
npx create-kubojs@latest --database postgres --orm drizzle --auth better-auth --addons pwa biome
```

Create a project with Elysia backend and Node.js runtime:

```bash
npx create-kubojs@latest --backend elysia --runtime node
```

Create a project with multiple frontend options (one web + one native):

```bash
npx create-kubojs@latest --frontend tanstack-router native-bare
```

Create a project with examples:

```bash
npx create-kubojs@latest --examples todo ai
```

Create a project with Turso database setup:

```bash
npx create-kubojs@latest --database sqlite --orm drizzle --db-setup turso
```

Create a project with Supabase PostgreSQL setup:

```bash
npx create-kubojs@latest --database postgres --orm drizzle --db-setup supabase --auth better-auth
```

Create a project with Convex backend:

```bash
npx create-kubojs@latest --backend convex --frontend tanstack-router
```

Create a project with documentation site:

```bash
npx create-kubojs@latest --addons s3-storage
```

Create a minimal TypeScript project with no backend:

```bash
npx create-kubojs@latest --backend none --frontend tanstack-router
```

Create a backend-only project with no frontend:

```bash
npx create-kubojs@latest --frontend none --backend hono --database postgres --orm drizzle
```

Create a simple frontend-only project:

```bash
npx create-kubojs@latest --backend none --frontend next --addons none --examples none
```

Create a Cloudflare Workers project:

```bash
npx create-kubojs@latest --backend hono --runtime workers --database sqlite --orm drizzle --db-setup d1
```

Create a self-hosted fullstack project on Cloudflare with D1:

```bash
npx create-kubojs@latest --backend self --frontend next --api trpc --database sqlite --orm drizzle --db-setup d1 --web-deploy cloudflare
```

Create a self-hosted project that ships as Docker containers (web + server + database via Docker Compose):

```bash
npx create-kubojs@latest --frontend tanstack-router --backend hono --runtime bun --database postgres --orm drizzle --db-setup docker --web-deploy docker --server-deploy docker
```

Create a minimal API-only project:

```bash
npx create-kubojs@latest --frontend none --backend hono --api trpc --database none --addons none
```

## Compatibility Notes

- **Convex backend**: Requires `database`, `orm`, `api`, `runtime`, and `server-deploy` to be `none`; auth can be `better-auth`, `clerk`, or `none` depending frontend compatibility
- **Backend 'none'**: If selected, this option will force related options like API, ORM, database, authentication, and runtime to 'none'. Examples will also be disabled (set to none/empty).
- **NestJS backend**: Generated servers use NestJS 12, so use Node.js 22.18+ or 24 when running on Node. On Node.js 20, npm reports `EBADENGINE` for a NestJS dependency and tsdown is not supported. The initial KuboJS templates support PostgreSQL + Prisma, Better Auth or no authentication, and no API layer. These are current template capabilities, not limitations of NestJS itself; additional database, ORM, API, and example integrations can be added independently.
- **Frontend 'none'**: Creates a backend-only project. When selected, PWA, Tauri, Electrobun, and certain examples may be disabled.
- **API 'none'**: Disables tRPC/oRPC/Orval setup. Can be used with backend frameworks for REST APIs or custom API implementations.
- **API 'orval'**: Generates a local OpenAPI contract, REST handlers, and typed Fetch client for Hono. Orval requires `--backend hono`; run `bun run api:generate` after changing `apps/api/openapi.yaml`.
- **Database 'none'**: Disables database setup and requires ORM to be `none`.
- **ORM 'none'**: Can be used when you want to handle database operations manually or use a different ORM.
- **Runtime 'none'**: Only available with Convex backend, backend `none`, or backend `self`.
- **Cloudflare Workers runtime**: Only compatible with Hono backend. If a database is used, MongoDB is not supported.
- **Cloudflare D1 setup**: Requires `sqlite` and either `--runtime workers --server-deploy cloudflare` or `--backend self --web-deploy cloudflare`. For `backend self`, D1 is supported on `next`, `tanstack-start`, `nuxt`, `svelte`, and `astro`.
- **Addons 'none'**: Skips all addons.
- **Testing 'none'**: Skips all testing tools. Playwright requires a web frontend.
- **Examples 'none'**: Skips all example implementations (todo, AI chat).
- **Nuxt, Svelte, SolidJS, Astro, and Angular** frontends are not compatible with tRPC; use oRPC, Orval, or no API layer.
- **PWA support** requires TanStack Router, React Router, Next.js, or SolidJS
- **Tauri desktop app** requires TanStack Router, React Router, TanStack Start, Next.js, Nuxt, SvelteKit, SolidJS, or Astro
- **Electrobun desktop app** requires TanStack Router, React Router, TanStack Start, Next.js, Nuxt, SvelteKit, SolidJS, or Astro. Desktop packaging uses static web assets, so SSR-first frontends need a static/export build before desktop builds will work.
- **Angular** needs Node.js `^22.22.3`, `^24.15.0`, or `>=26`. It is a static web app, so it is not compatible with Convex, `--backend self`, Clerk, payments, observability, PWA, Tauri, Electrobun, or Vite+ yet.
- **AI example** is not compatible with Solid, Astro, or Angular. With Convex backend, it also excludes Nuxt and Svelte.

## Project Structure

The created project follows a clean monorepo structure:

```
my-kubo-app/
├── apps/
│   ├── web/          # Frontend application
│   ├── server/       # Backend API
│   ├── native/       # (optional) Mobile application
│   └── docs/         # (optional) Documentation site
├── packages/         # Shared packages
└── README.md         # Auto-generated project documentation
```

After project creation, you'll receive detailed instructions for next steps and additional setup requirements.
