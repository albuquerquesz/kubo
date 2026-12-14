# The command the Stack Builder copies now shows every choice in your stack

Summary and meta description (148 characters): Why the command copied from the Kubo Stack Builder now carries the flags of the stack you chose, and how that helps you review and repeat a project.

Slug: comando-do-builder-com-todas-as-flags
Publication date: 2026-12-14

## A short command hides decisions

When a create command ends with `--yes`, it says one thing: use the defaults. It works, but whoever reads the terminal history six months later cannot tell what the choices were.

The Kubo Stack Builder changed that on December 7. According to the change description, the copied command stopped hiding the default stack behind `--yes` and now shows the flags of the stack you picked.

## What you get with the flags in plain sight

- **Review.** Before running it, you can read `--frontend`, database, ORM and the rest in the command itself.
- **Repetition.** The command works as a record: the same text creates the same project.
- **Team conversation.** Pasting the command into a chat already explains the stack, no screenshot needed.

If you want to check before any file is written, the CLI has the `--dry-run` option, which validates the configuration, compatibility and directory handling without writing anything.

```bash
kubojs my-app --yes --dry-run
```

## Architecture options go into the command

When you pick an architecture in the Stack Builder, the copied command, the preview and the share link use that choice, as the architecture documentation describes. The matching flag is `--architecture`, with the values `feature`, `layered` or `clean`.

## An honest warning on the MERN preset

The same change added a warning to the MERN preset card. The text says that shortcut still does not pass the smoke test: with `--yes`, the CLI stops at the MongoDB Atlas setup, and the typecheck finds two `mongodb` packages. It also says you can build the same pieces without using the card.

Putting the limitation inside the interface saves people from finding out after the install. Check the current card in the Stack Builder, because the warning may change once the problem is fixed.

## Takeaway

A command that shows your choices is a command you can review. Kubo is free and open source, and the Stack Builder is the place to build yours.
