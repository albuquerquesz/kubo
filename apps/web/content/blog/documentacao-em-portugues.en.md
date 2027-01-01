# Documentation in Portuguese: when the guide speaks the builder's language

Summary and meta description (146 characters): What changes when a dev tool's documentation is written in Portuguese, what stays in English and how to write guides that read without effort.

Slug: documentacao-em-portugues
Publication date: 2026-12-07

## It starts with an English page at eleven at night

Picture this: you are tired, the project is stuck and the answer is on a technical page in English. You read it, reread it, translate a sentence in your head and lose the thread of the explanation.

It isn't a lack of English. In the middle of a problem, every small extra effort costs a lot. A guide in your own language takes that effort out of the way.

## What language changes in documentation

- **Reading speed.** You understand the explanation on the first pass.
- **Who arrives.** Someone just starting, who doesn't yet master technical English, comes in through the front door.
- **Confidence.** Understanding the whole guide gives more security to follow the steps.
- **Sharing.** Passing a guide to a teammate gets simpler.

## What stays in English

Documentation in Portuguese is not a translation of everything. Some things stay as they are, and that's good:

- names of commands, flags and files, because you will type them;
- error messages, for whoever searches the error later;
- terms the community uses in English, like build, deploy and lint.

The trick is to keep the code and the terms fixed and translate the explanation around them.

## How to write a guide that reads without effort

1. **Start with the result.** Say what the person will have at the end before listing the steps.
2. **One step at a time.** Each step, one action and one command.
3. **Show the expected output.** Whoever runs it needs to know it worked.
4. **Explain the why in one sentence.** Without it the guide becomes a recipe without understanding.
5. **Keep the terms the same.** If you call something "stack" on the first page, call it that on all of them.

## A good test for your guide

Ask someone who has never seen the project to follow the guide out loud, without you around. Watch where they hesitate:

- If they ask "is this a command or an explanation?", the visual separation is weak.
- If they don't know whether they finished, the expected output is missing.
- If they go back twice to the same paragraph, the paragraph does too much.

Each hesitation is a cheap improvement. An hour of testing with one person is worth more than ten reviews alone.

## An example

Kubo is a public CLI for people who write TypeScript. Its documentation is written as guides in Portuguese, and the site also speaks Portuguese, like the "Montar minha stack" button and the title "Pare de montar. Comece a publicar."

The command recommended in the README is:

```bash
bun create kubojs@latest
```

## Common traps

- **Translating a command name.** Whoever types needs the original name.
- **Mixing two languages in one sentence without criteria.** Choose what stays fixed and keep it.
- **Letting the guide age.** Outdated documentation in any language gets in the way.
- **Forgetting who writes the search.** Someone will look up the error in English. Leave the error message in the text.
- **Treating translation as an end.** A good guide is also well organized.

## Checklist

- Does the guide start with the result?
- Does each step have a command and the expected output?
- Are command and flag names in the original?
- Are the terms the same from start to finish?
- Does the error message appear in the text, for whoever searches?

## Wrapping up

Writing documentation in the language of those who build is a way of respecting the person's time. The code stays as it is, and the explanation starts talking to whoever is on the other side.

## Keep reading

- [You probably don't need useEffect](https://albuquerquesz.com/article/voce-nao-precisa-de-useeffect)
- [When to use Zustand: a criterion for deciding before you install](https://albuquerquesz.com/article/quando-usar-zustand)
