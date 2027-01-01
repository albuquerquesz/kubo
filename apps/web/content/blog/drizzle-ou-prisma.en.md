# Drizzle or Prisma: which one to choose in 2027

Summary and meta description (149 characters): Drizzle or Prisma in 2027: when to use each, what changes with Prisma 8, what we tested on SQLite and how to generate a TypeScript project with both.

Slug: drizzle-ou-prisma
Publication date: 2027-01-01

## The short answer

Choose **Drizzle** if you want to write queries close to SQL and declare the schema in TypeScript, with no client generation step.

Choose **Prisma** if you prefer to describe your models in a dedicated file and query through a client generated from it.

Before installing Prisma, pick the version. Prisma 8 was released on December 22, 2026 and changes the model file, the commands and the queries. `npm install prisma` already brings version 8. If you are following a tutorial written for Prisma 7, install `prisma@7`.

## Side by side

| Point                     | Drizzle 0.45                                       | Prisma 7                                         | Prisma 8                                                               |
| ------------------------- | -------------------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------- |
| Where models live         | TypeScript files                                   | `schema.prisma`                                  | `contract.prisma` or `contract.ts`                                     |
| After changing a model    | Apply it to the database                           | Generate the client and apply it to the database | `contract emit`, plan and apply the migration                          |
| Status on January 1, 2027 | Current stable version; 1.0 is a release candidate | Fixes until June 22, 2028                        | Current version; PostgreSQL is ready, other databases are Early Access |

## The same query in both

Fetching users with their sessions, in the projects we generated for this article. In Drizzle:

```ts
const users = await db.query.user.findMany({ with: { sessions: true } });
```

In Prisma 7:

```ts
const users = await prisma.user.findMany({ include: { sessions: true } });
```

In Drizzle you can also use the SQL like API, with `select`, `from` and `leftJoin`, described in the [official overview](https://orm.drizzle.team/docs/overview).

## What changes with Prisma 8

According to the [release status page](https://www.prisma.io/docs/orm/release-status):

- The version 8 command line tool does not read `schema.prisma` and has no `generate`, `migrate dev` or `db push`.
- It requires Node.js 22.18 or newer on the 22 line, 24.11 or newer on the 24 line, or 26 and later, plus TypeScript 5.9 or newer.
- Some Prisma 7 features are not there yet, such as filtering inside JSON columns and nested `upsert`.

According to the [supported databases list](https://www.prisma.io/docs/orm/supported-databases), PostgreSQL is Generally Available. MySQL, MariaDB, SQLite and MongoDB are in Early Access. SQL Server and CockroachDB still need Prisma 7.

To stay on Prisma 7:

```bash
npm install --save-dev prisma@7
npm install @prisma/client@7
```

## And Drizzle 1.0

The stable version on npm is 0.45.4. Version 1.0 is a release candidate, and the docs already show several installs with `@rc`. Check the version before copying a command. Upgrading means converting the migrations folder and reviewing code changes, described in the [upgrade guide](https://orm.drizzle.team/docs/upgrade-v1).

## When to choose each

- New project on SQLite or MySQL: Drizzle 0.45 or Prisma 7 avoid depending on an Early Access library.
- New project on PostgreSQL and willing to adopt a just released version: Prisma 8 is worth evaluating.
- Team already running Prisma 7 in production: no rush. Lock version 7 and plan the move with the official guide.
- Team comfortable with SQL: Drizzle stays closer to what you already know.
- MongoDB: Drizzle is not an option. Kubo offers Mongoose or Prisma, and with Prisma it still installs version 6.19.3. According to Prisma, version 6 stopped receiving updates on November 19, 2026. For a new project, prefer Mongoose, or evaluate Prisma 8, where MongoDB is in Early Access.

We did not compare performance. If that decides your choice, measure with your own queries and database.

## How to try both with Kubo

The [Stack Builder](/new) generates projects with Drizzle or Prisma. On January 1, 2027, Kubo 0.7.2 installs Drizzle 0.45 or, on SQL databases, Prisma 7. It does not install Prisma 8 yet.

```bash
npm create kubojs@latest app-drizzle -- --database sqlite --orm drizzle
npm create kubojs@latest app-prisma -- --database sqlite --orm prisma
```

The `--` makes npm pass the options on to Kubo. Without `--yes`, answer what the terminal asks.

We tested both on SQLite with a Hono backend, Bun runtime, Bun as package manager, tRPC, Better Auth and Turborepo: the project installed, `db:push` left the database matching the schema, `check-types` passed and the query above ran. With Prisma we also ran `db:generate`. We did not test the `npm` commands above in interactive mode, nor PostgreSQL and MySQL against a real server.

In the Prisma 7 project, the terminal may suggest upgrading to the newest version. Do not do it without a plan: with Prisma 8, `prisma generate` fails.

## Questions

### Will Prisma 7 stop working?

No. According to Prisma, version 7 receives bug and security fixes until June 22, 2028.

### Can I switch ORMs later?

Yes, but it is manual work: the schema, the queries and the migration history all change. Kubo creates the project and does not convert one ORM into another.

### Which one does Kubo use by default?

Drizzle. It is what the `--yes` option applies.
