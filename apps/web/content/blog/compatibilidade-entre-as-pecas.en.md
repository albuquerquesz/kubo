# Compatibility between the pieces: the work nobody sees in a stack

Summary and meta description (146 characters): Picking a database, ORM, auth and deploy is easy one by one. The combination is the hard part. See where incompatibility hides and how to check early.

Slug: compatibilidade-entre-as-pecas
Publication date: 2026-12-07

## It starts with each piece working

Picture this: you chose a database, an ORM, an auth library and a deploy platform. Each has good documentation, and each works on its own.

When you put them together, something doesn't fit. The ORM version doesn't talk to that driver. Auth expects a kind of session the backend doesn't deliver. The deploy doesn't run the runtime you picked. None of this was written on anyone's page.

## Why the combination is the hard part

A stack of six pieces doesn't have six decisions, it has many more. Each pair of pieces can have a rule: it works, it works with an adjustment, or it doesn't work.

The problem is that this information lives in few places. Each project's documentation talks about the project itself. Knowledge of how they meet lives in issues, in third party examples and in the experience of whoever went through it.

## Where incompatibility tends to hide

- **Versions.** One piece asks for a new version of a library that another doesn't support yet.
- **Runtime.** Something that runs on Node may not run in another execution environment.
- **Types.** TypeScript only complains when both pieces are in the same project.
- **Deploy platform.** Some features depend on where the code runs.
- **Configuration.** Two tools want to touch the same file.

## How to check early

The best defense is to test the whole combination before writing product code. A short script:

1. Generate the project with the chosen pieces.
2. Install the dependencies.
3. Run the type check.
4. Run the build.

If all four steps pass, the combination at least holds together. If something fails, you found out on day one and not in week three.

## What to do when something doesn't fit

When a combination fails, resist the urge to swap everything. A safer path:

1. Read the whole error, without jumping to the first search result's fix.
2. Isolate the pair of pieces that are fighting, testing one at a time.
3. Look for a version where the pair is supported.
4. If none exists, swap only one of the two and run the script again.

Write down what you found. The next person on the team, or you in three months, will thank you.

## An example

Kubo is a public CLI for people who write TypeScript. In its product map, success for the user is described in four steps: understand the philosophy, trust the compatibility, assemble the stack and start.

Notice the second step. Trusting compatibility comes before assembling the stack. It is an admission that the invisible work is there.

The command recommended in the README is:

```bash
bun create kubojs@latest
```

## Common traps

- **Testing piece by piece.** Each one passes, and the set fails.
- **Choosing by tutorial.** The tutorial uses the versions from the day it was written.
- **Leaving deploy for last.** It's where most combinations break.
- **Pinning everything and never looking.** A pinned version gives predictability, but needs review.
- **Blaming the tool.** First check that the pair of pieces is supported.

## Checklist

- Did I test the whole combination, not only each piece?
- Did I generate, install, type check and run the build?
- Is deploy part of the test?
- Do I know which version of each piece I am using?

## Wrapping up

A stack is not a list of good tools, it is a set that works together. The earlier you test the set, the cheaper it is to find what doesn't fit.

## Keep reading

- [Feature architecture: organize your code by topic, not by layer](https://albuquerquesz.com/article/arquitetura-por-feature)
- [Choosing a stack: decide out loud before you install](https://albuquerquesz.com/article/escolha-de-stack-explicita)
