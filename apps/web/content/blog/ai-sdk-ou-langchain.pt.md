# AI SDK ou LangChain: qual usar em TypeScript em 2027

Meta description (143 caracteres): AI SDK ou LangChain em TypeScript: quando usar cada um, o mesmo agente escrito nos dois, o que testamos sem chave de API e como juntar os dois.

Slug: ai-sdk-ou-langchain
Data de publicação: 2027-01-01

## A resposta curta

Comece pelo **AI SDK** se você quer colocar IA em um app TypeScript: um chat com resposta aparecendo aos poucos, uma resposta em JSON ou um agente com algumas ferramentas.

Escolha **LangChain** se o agente é o centro do produto e precisa pausar, salvar cada passo e continuar depois, ou se você quer peças prontas para carregar, dividir e buscar documentos.

A escolha não precisa ser definitiva. Existe um [adaptador oficial](https://ai-sdk.dev/providers/adapters/langchain) que liga um agente LangChain à tela de chat do AI SDK.

O AI SDK é mantido pela Vercel e também aparece como "Vercel AI SDK". Aqui, LangChain é a versão para JavaScript e TypeScript, não a de Python.

## Lado a lado

| Ponto                           | AI SDK 7.1                                               | LangChain 1.6                                                                        |
| ------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Agente com ferramentas          | `ToolLoopAgent`                                          | `createAgent`                                                                        |
| Tela de chat                    | `useChat` para React e Vue; `Chat` para Svelte e Angular | `useStream` para React; os pacotes de Vue, Svelte e Angular deixaram de ser mantidos |
| Guardar a conversa              | Você salva as mensagens no seu banco                     | Um checkpointer salva o estado, com pacotes para SQLite, PostgreSQL, MongoDB e Redis |
| Aprovação humana                | `toolApproval`                                           | `humanInTheLoopMiddleware`, com checkpointer                                         |
| Busca em documentos             | Funções de embedding e reordenação; o resto é seu        | Carregadores, divisores de texto e bancos vetoriais integrados                       |
| Teste sem chamar a API          | `MockLanguageModelV4`                                    | `fakeModel`                                                                          |
| Node.js, segundo a documentação | 22 ou mais                                               | 22 ou mais                                                                           |

As versões são as do npm em 1º de janeiro de 2027: `ai` 7.1.23 e `langchain` 1.6.16.

## O mesmo agente nos dois

Um agente que consulta o status de um pedido. No AI SDK, depois de `npm install ai zod`:

```ts
import { isStepCount, tool, ToolLoopAgent, type LanguageModel } from "ai";
import { z } from "zod";

export function createOrderAgent(model: LanguageModel) {
  return new ToolLoopAgent({
    model,
    stopWhen: isStepCount(5),
    tools: {
      getOrder: tool({
        description: "Busca o status de um pedido",
        inputSchema: z.object({ id: z.string() }),
        execute: async ({ id }) => ({ id, status: "enviado" }),
      }),
    },
  });
}
```

No LangChain, depois de `npm install langchain @langchain/core zod`:

```ts
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { createAgent, tool } from "langchain";
import { z } from "zod";

const getOrder = tool(async ({ id }) => JSON.stringify({ id, status: "enviado" }), {
  name: "getOrder",
  description: "Busca o status de um pedido",
  schema: z.object({ id: z.string() }),
});

export function createOrderAgent(model: BaseChatModel) {
  return createAgent({ model, tools: [getOrder] });
}
```

Para um agente pequeno, o código é quase igual. O que pesa na decisão é o que vem em volta: a tela, o estado e os documentos.

No AI SDK, `isStepCount(5)` limita o agente a cinco passos. Sem essa linha, o `ToolLoopAgent` [para em 20](https://ai-sdk.dev/docs/agents/loop-control). Defina um limite, porque cada passo é uma chamada paga ao modelo.

## Quando o agente precisa esperar

Imagine um agente que pede aprovação antes de estornar uma compra. A pessoa pode responder no dia seguinte, com o servidor já reiniciado.

Testamos esse caso nos dois, com modelos simulados. Um processo pediu a aprovação e terminou. Outro processo leu o estado salvo, recebeu o "sim" e só então executou o estorno simulado.

- **No LangChain**, o [checkpointer](https://docs.langchain.com/oss/javascript/langgraph/persistence) gravou e leu o estado em SQLite. Depois de configurar o SQLite, só informamos o identificador da conversa.
- **No AI SDK**, a [aprovação](https://ai-sdk.dev/docs/agents/tool-approvals) também funcionou, mas salvar e carregar as mensagens foi código nosso.

Se o processo cair no meio de um passo, o `ToolLoopAgent` sozinho não recupera o trabalho. O AI SDK tem integrações para isso, explicadas na página sobre [execução durável](https://ai-sdk.dev/docs/agents/durability). Não testamos essas integrações.

## Teste sem gastar com a API

As duas bibliotecas têm modelos falsos, que devolvem a resposta que você escreveu. Com eles, dá para testar se a ferramenta certa foi chamada, sem chave e sem custo. No LangChain:

```ts
import { AIMessage } from "@langchain/core/messages";
import { fakeModel } from "langchain";

const model = fakeModel()
  .respondWithTools([{ name: "getOrder", args: { id: "42" } }])
  .respond(new AIMessage("O pedido 42 foi enviado."));

const result = await createOrderAgent(model).invoke({
  messages: [{ role: "user", content: "Cadê o pedido 42?" }],
});
```

No AI SDK, o equivalente está no [guia de testes](https://ai-sdk.dev/docs/ai-sdk-core/testing). Esse tipo de teste confere o seu código, não a qualidade das respostas. Para isso, você precisa avaliar com o modelo de verdade.

## Com que frequência você vai migrar

O AI SDK lançou a versão 5 em julho de 2025, a 6 em dezembro de 2025 e a 7 em junho de 2026. Cada versão maior traz um guia de mudanças, e a [migração para a 7](https://ai-sdk.dev/docs/migration-guides/migration-guide-7-0) tem ferramentas que ajustam parte do código.

O LangChain promete, na [política de versões](https://docs.langchain.com/oss/javascript/release-policy), não quebrar a API pública de `langchain` e `@langchain/core` durante toda a linha 1.x. Quando a 2.0 sair, a 1.0 ainda terá manutenção por pelo menos um ano. Outros pacotes têm ritmo próprio: o `@langchain/react`, usado na tela, foi da versão 1.0, em maio de 2026, à 2.0, em dezembro do mesmo ano.

Nos dois casos, fixe a versão e desconfie de tutorial antigo. Nomes de funções mudaram bastante.

## Como escolher

- Chat dentro de um app React, Vue, Svelte ou Angular: AI SDK.
- Extrair dados de um texto em JSON: AI SDK.
- Busca em muitos tipos de documento, com peças prontas: LangChain.
- Agente longo, com pausas e retomada: LangChain. Se você já usa o AI SDK, avalie antes as integrações de execução durável.
- Agente em LangChain e tela em AI SDK: use o adaptador. No nosso teste, a resposta chegou em partes no formato que o `useChat` lê.
- Uma única chamada a um único modelo: talvez nenhum dos dois. O SDK do próprio provedor resolve.

Não comparamos velocidade nem qualidade de resposta. Nossos testes usaram modelos simulados.

## Um chat com AI SDK gerado pelo Kubo

O [Kubo](/new) tem um exemplo de chat com IA, e ele usa o AI SDK. Não há opção de LangChain. Este comando cria o projeto com Hono, TanStack Router e SQLite:

```bash
npm create kubojs@latest app-ia -- \
  --frontend tanstack-router --backend hono --runtime bun \
  --database sqlite --orm drizzle --api trpc --auth better-auth \
  --addons turborepo --examples ai --package-manager bun --install
```

Não junte `--yes` com `--examples`: o Kubo recusa a combinação. As outras opções estão na [documentação da CLI](/docs/cli/options). Se o terminal perguntar mais alguma coisa, responda. Nós rodamos sem terminal interativo, e o Kubo usou os padrões no que faltava.

Geramos esse projeto com o Kubo 0.7.2. Ele instalou o AI SDK 7.1.23, o `check-types` passou e a rota de chat respondeu em partes com um modelo simulado. Não chamamos o Gemini de verdade. O exemplo é um ponto de partida: ele não salva conversas nem traz ferramentas.

Antes de usar, ajuste três coisas em `apps/server`:

1. Coloque a sua chave em `GOOGLE_GENERATIVE_AI_API_KEY`, no arquivo `.env`.
2. Troque o modelo `gemini-2.5-flash`. O Google o [descontinuou](https://ai.google.dev/gemini-api/docs/deprecations) e, desde 1º de dezembro de 2026, envia esses pedidos ao `gemini-3.5-flash-lite`, com o preço dele.
3. Retire o `devToolsMiddleware` antes de publicar. Ele serve só para desenvolvimento e dá erro quando `NODE_ENV` é `production`. No nosso teste em Debian, ele também falhou no desenvolvimento, porque a pasta do projeto permitia escrita pelo grupo.

Se você prefere que um agente de código crie o projeto, veja como funciona a [criação por MCP](/blog/mcp-config-explicita-antes-de-criar).

## Perguntas

### Preciso hospedar na Vercel para usar o AI SDK?

Não. Nossos testes rodaram em uma máquina Linux comum. Só preste atenção no modelo: quando você passa apenas um texto, como "provedor/modelo", o AI SDK usa o AI Gateway da Vercel por padrão, e ele exige autenticação própria. Para falar direto com o provedor, instale o pacote dele, como o @ai-sdk/google.

### Preciso do LangSmith para usar o LangChain?

Não. O LangSmith é a plataforma de monitoramento e avaliação da mesma empresa. Rodamos os exemplos deste artigo sem conta nem chave.

### Qual a diferença entre LangChain e LangGraph?

O LangGraph é a camada de baixo, que controla os passos, o estado e as pausas. O LangChain usa essa camada para oferecer um agente pronto. Comece pelo LangChain e desça para o LangGraph quando precisar desenhar o fluxo passo a passo.

### Posso trocar de um para o outro depois?

Pode, mas não é automático. Mantenha as funções das ferramentas em arquivos separados, sem importar nenhuma das duas bibliotecas. Assim, você troca o agente e reaproveita a regra de negócio.
