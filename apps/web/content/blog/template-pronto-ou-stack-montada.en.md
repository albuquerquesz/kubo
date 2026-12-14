# Ready made template or a stack you assemble: how to choose in Kubo

Summary and meta description (151 characters): What the Kubo templates mern, pern, t3 and uniwind are, what each one brings and when to assemble the stack piece by piece instead of using a shortcut.

Slug: template-pronto-ou-stack-montada
Publication date: 2026-12-14

## Two paths to the same command

In Kubo you can start from a ready made template or assemble the stack piece by piece. The documentation lists the `--template` option with five values: `none` (no template, the default), `mern`, `pern`, `t3` and `uniwind`.

```bash
kubojs --template t3
```

In the Stack Builder, the same shortcuts show up as preset cards.

## What each template brings

From the preset configuration in the Stack Builder code:

- **T3:** Next.js, tRPC, Prisma, PostgreSQL and Better Auth, with Biome and Turborepo as addons.
- **PERN:** PostgreSQL, Express and React with TanStack Router, plus Drizzle, tRPC, Better Auth and Turborepo, with the todo example.
- **MERN:** MongoDB, Express and React with React Router, with Mongoose, oRPC, Better Auth and Turborepo. That card carries a warning: the shortcut still does not pass the smoke test, and the card says you can build the same pieces without it.
- **Uniwind:** a native app with Expo and Uniwind, with no backend services.

## When a template helps

A template helps when the set is already what you wanted. You save the choices, and the stack name communicates the idea to the team: whoever hears T3 already pictures the general design.

## When to assemble it piece by piece

Assembling the stack pays off when one part of the shortcut does not fit. Maybe you want PERN but with another API, or T3 with another database. In that case the Stack Builder lets you swap each piece, and the copied command shows the flags of your choice.

Before writing any file, the `--dry-run` option validates the configuration and compatibility.

## A simple rule

If the template covers 90% of what you need and you accept the other 10%, use the template. If you already know what you want to change, assemble the stack.

Kubo is free and open source. The starting point is the Stack Builder.
