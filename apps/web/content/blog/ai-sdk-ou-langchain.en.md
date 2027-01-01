# AI SDK vs LangChain: which to use in TypeScript in 2027

Summary and meta description (143 characters): AI SDK vs LangChain in TypeScript: when to use each, the same agent written in both, what we tested without an API key and how to combine them.

Slug: ai-sdk-ou-langchain
Publication date: 2027-01-01

## The short answer

Start with the **AI SDK** if you want to add AI to a TypeScript app: a chat that streams its answers, a JSON response or an agent with a few tools.

Choose **LangChain** if the agent is the core of the product and has to pause, save each step and continue later, or if you want ready-made pieces to load, split and search documents.

The choice does not have to be final. An [official adapter](https://ai-sdk.dev/providers/adapters/langchain) connects a LangChain agent to the AI SDK chat interface.

The AI SDK is maintained by Vercel and is also called the "Vercel AI SDK". Here, LangChain means the JavaScript and TypeScript version, not the Python one.

## Side by side

| Point                           | AI SDK 7.1                                                 | LangChain 1.6                                                                           |
| ------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Agent with tools                | `ToolLoopAgent`                                            | `createAgent`                                                                           |
| Chat interface                  | `useChat` for React and Vue; `Chat` for Svelte and Angular | `useStream` for React; the Vue, Svelte and Angular packages are no longer maintained    |
| Saving the conversation         | You save the messages in your own database                 | A checkpointer saves the state, with packages for SQLite, PostgreSQL, MongoDB and Redis |
| Human approval                  | `toolApproval`                                             | `humanInTheLoopMiddleware`, with a checkpointer                                         |
| Document search                 | Embedding and reranking functions; the rest is up to you   | Built-in loaders, text splitters and vector store integrations                          |
| Testing without calling the API | `MockLanguageModelV4`                                      | `fakeModel`                                                                             |
| Node.js, according to the docs  | 22 or newer                                                | 22 or newer                                                                             |

Versions are the ones on npm on January 1, 2027: `ai` 7.1.23 and `langchain` 1.6.16.

## The same agent in both

An agent that looks up the status of an order. With the AI SDK, after `npm install ai zod`:

```ts
import { isStepCount, tool, ToolLoopAgent, type LanguageModel } from "ai";
import { z } from "zod";

export function createOrderAgent(model: LanguageModel) {
  return new ToolLoopAgent({
    model,
    stopWhen: isStepCount(5),
    tools: {
      getOrder: tool({
        description: "Look up the status of an order",
        inputSchema: z.object({ id: z.string() }),
        execute: async ({ id }) => ({ id, status: "shipped" }),
      }),
    },
  });
}
```

With LangChain, after `npm install langchain @langchain/core zod`:

```ts
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { createAgent, tool } from "langchain";
import { z } from "zod";

const getOrder = tool(async ({ id }) => JSON.stringify({ id, status: "shipped" }), {
  name: "getOrder",
  description: "Look up the status of an order",
  schema: z.object({ id: z.string() }),
});

export function createOrderAgent(model: BaseChatModel) {
  return createAgent({ model, tools: [getOrder] });
}
```

For a small agent, the code is almost the same. What drives the decision is everything around it: the interface, the state and the documents.

In the AI SDK, `isStepCount(5)` limits the agent to five steps. Without that line, `ToolLoopAgent` [stops at 20](https://ai-sdk.dev/docs/agents/loop-control). Set a limit, because every step is a paid call to the model.

## When the agent has to wait

Picture an agent that asks for approval before refunding a purchase. The person may answer the next day, after the server has restarted.

We tested this case in both, with simulated models. One process asked for approval and exited. Another process read the saved state, received the "yes" and only then ran the simulated refund.

- **In LangChain**, the [checkpointer](https://docs.langchain.com/oss/javascript/langgraph/persistence) wrote and read the state in SQLite. Once SQLite was set up, all we passed was the conversation identifier.
- **In the AI SDK**, the [approval](https://ai-sdk.dev/docs/agents/tool-approvals) worked too, but saving and loading the messages was our own code.

If the process crashes in the middle of a step, `ToolLoopAgent` alone does not recover the work. The AI SDK has integrations for that, explained on the [durability page](https://ai-sdk.dev/docs/agents/durability). We did not test those integrations.

## Test without paying for the API

Both libraries ship fake models that return the answer you wrote. With them you can check that the right tool was called, with no key and no cost. In LangChain:

```ts
import { AIMessage } from "@langchain/core/messages";
import { fakeModel } from "langchain";

const model = fakeModel()
  .respondWithTools([{ name: "getOrder", args: { id: "42" } }])
  .respond(new AIMessage("Order 42 has shipped."));

const result = await createOrderAgent(model).invoke({
  messages: [{ role: "user", content: "Where is order 42?" }],
});
```

For the AI SDK, the equivalent is in the [testing guide](https://ai-sdk.dev/docs/ai-sdk-core/testing). This kind of test checks your code, not the quality of the answers. For that, you need to evaluate with the real model.

## How often you will migrate

The AI SDK released version 5 in July 2025, version 6 in December 2025 and version 7 in June 2026. Each major version comes with a guide to its changes, and the [move to version 7](https://ai-sdk.dev/docs/migration-guides/migration-guide-7-0) has tools that adjust part of the code.

LangChain promises, in its [release policy](https://docs.langchain.com/oss/javascript/release-policy), not to break the public API of `langchain` and `@langchain/core` during the whole 1.x line. Once 2.0 is out, 1.0 will still get maintenance for at least one year. Other packages move at their own pace: `@langchain/react`, used for the interface, went from version 1.0 in May 2026 to 2.0 in December of the same year.

Either way, lock the version and be wary of old tutorials. Many function names have changed.

## How to choose

- Chat inside a React, Vue, Svelte or Angular app: AI SDK.
- Extracting data from text as JSON: AI SDK.
- Search across many document types with ready-made pieces: LangChain.
- Long-running agent that pauses and resumes: LangChain. If you already use the AI SDK, evaluate its durability integrations first.
- Agent in LangChain and interface in the AI SDK: use the adapter. In our test, the answer arrived in chunks in the format `useChat` reads.
- A single call to a single model: maybe neither. The provider's own SDK is enough.

We did not compare speed or answer quality. Our tests used simulated models.

## An AI SDK chat generated by Kubo

[Kubo](/new) has an AI chat example, and it uses the AI SDK. There is no LangChain option. This command creates the project with Hono, TanStack Router and SQLite:

```bash
npm create kubojs@latest app-ia -- \
  --frontend tanstack-router --backend hono --runtime bun \
  --database sqlite --orm drizzle --api trpc --auth better-auth \
  --addons turborepo --examples ai --package-manager bun --install
```

Do not combine `--yes` with `--examples`: Kubo rejects it. The other options are in the [CLI documentation](/docs/cli/options). If the terminal asks for anything else, answer it. We ran it without an interactive terminal, and Kubo used its defaults for the rest.

We generated this project with Kubo 0.7.2. It installed AI SDK 7.1.23, `check-types` passed and the chat route answered in chunks with a simulated model. We did not call the real Gemini. The example is a starting point: it does not save conversations and has no tools.

Before using it, adjust three things in `apps/server`:

1. Put your key in `GOOGLE_GENERATIVE_AI_API_KEY`, in the `.env` file.
2. Replace the `gemini-2.5-flash` model. Google [deprecated it](https://ai.google.dev/gemini-api/docs/deprecations) and, since December 1, 2026, routes those requests to `gemini-3.5-flash-lite`, at that model's price.
3. Remove `devToolsMiddleware` before you deploy. It is for development only and throws an error when `NODE_ENV` is `production`. In our test on Debian it also failed in development, because the project folder was writable by the group.

If you would rather have a coding agent create the project, see how [creation through MCP](/blog/mcp-config-explicita-antes-de-criar/en) works.

## Questions

### Do I need to host on Vercel to use the AI SDK?

No. Our tests ran on an ordinary Linux machine. Just watch the model setting: when you pass only a string, such as "provider/model", the AI SDK goes through the Vercel AI Gateway by default, which needs its own authentication. To talk to the provider directly, install its package, such as @ai-sdk/google.

### Do I need LangSmith to use LangChain?

No. LangSmith is the monitoring and evaluation platform from the same company. We ran the examples in this article without an account or a key.

### What is the difference between LangChain and LangGraph?

LangGraph is the lower layer, which controls steps, state and pauses. LangChain uses that layer to offer a ready-made agent. Start with LangChain and move down to LangGraph when you need to design the flow step by step.

### Can I switch from one to the other later?

Yes, but it is not automatic. Keep the tool functions in separate files that import neither library. That way you replace the agent and reuse the business logic.
