# An open scaffolding tool: read what generates your project

Summary and meta description (141 characters): Why it pays to prefer an open source project scaffolding tool, what you can read in it and how to use that to your advantage day to day.

Slug: ferramenta-de-scaffold-aberta
Publication date: 2026-12-07

## It starts with a folder that appeared

Picture this: you run a command and, within seconds, a folder full of files shows up: config, scripts, dependencies, an example screen. You didn't write any of it, but you will live in it for months.

Who decided that package goes in? Why is the build script that one? With a closed tool, the answer is "because". With an open tool, the answer is in the generator's code, and you can read it.

## What a scaffolding tool decides for you

Almost everything in the new folder was someone's decision:

- which dependencies come in and in which version;
- what the scripts are called and what they do;
- how the pieces connect, like database and ORM, or auth and backend;
- what is left out, so the project starts small.

These decisions rule your project on day one. Knowing where they come from is worth more than it seems.

## What changes when the code is open

Open, here, means three practical things.

**You read the generator.** If a package showed up and you didn't understand it, you look in the code for where it came from instead of guessing.

**You fix it.** Found a mistake in a template? You can open an issue or propose the change, and the fix reaches everyone.

**You are not held hostage.** If the tool changes direction, the code is still there and you can take a copy.

## An example

Kubo is a public CLI for people who write TypeScript. The philosophy in its documentation says it is free and open source, assembles only what the project needs, starts from a minimal template and uses current dependencies.

The command recommended in the README is:

```bash
bun create kubojs@latest
```

There are also `pnpm create kubojs@latest` and `npx create-kubojs@latest`.

## How to take advantage of this

Before adopting a tool like this, a twenty minute exercise helps:

1. Generate a test project with the options you would really use.
2. Open `package.json` and read each dependency. Anything you didn't expect?
3. Read the scripts. Can you tell what each does just by looking?
4. Look in the generator's code for where a surprising choice came from.

If the answers come without effort, the generator is readable. If you need a map to understand it, the tool asks for more trust than it deserves.

## Common traps

- **Mistaking open for good.** Open code lets you check, but it doesn't check for you. Really read.
- **Never looking inside.** The benefit of being open only exists if someone opens it. Do it at least once.
- **Copying without understanding.** A template that works doesn't explain why it works. Write down what you decided to keep.
- **Expecting the tool to decide your case.** A minimal template is a start, and the rest is yours.

## Checklist

- Do I know where the generator's code lives?
- Did I open the generated project and read the dependencies?
- Did something surprise me, and did I look for the reason?
- Do I know how to propose a fix if I find a mistake?

## Wrapping up

A tool that generates your project has a voice in your code forever. Picking one you can read is the cheapest way to know what that voice is saying.

## Keep reading

- [Choosing a stack: decide out loud before you install](https://albuquerquesz.com/article/escolha-de-stack-explicita)
- [When to use Zustand: a criterion for deciding before you install](https://albuquerquesz.com/article/quando-usar-zustand)
