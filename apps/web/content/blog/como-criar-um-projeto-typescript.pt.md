# Como criar um projeto TypeScript com o Kubo

Meta description (150 caracteres): O comando para criar um projeto TypeScript com o Kubo, a stack que o --yes usa e o que a CLI não faz.

Slug: /article/como-criar-um-projeto-typescript
Data de publicação: 2026-11-29

## A resposta curta

O Kubo é uma CLI de código aberto que cria um projeto TypeScript novo. Você não instala nada globalmente. Com Node.js 20 ou mais, o comando é `npm create kubojs@latest`. O mesmo vale para pnpm e bun.

O comando pergunta frontend, backend, banco, ORM, API, auth e addons. Se você passar `--yes`, ele pula as perguntas e usa a configuração padrão do código.

## O que você precisa antes

Node.js 20 ou mais. A documentação recomenda a versão LTS. Git é opcional: o padrão do `--yes` inicia um repositório, e `--no-git` desliga isso. Bun só é obrigatório se você quiser o Bun como gerenciador ou como runtime do servidor.

## Os três jeitos de chamar

No terminal, qualquer um destes abre o fluxo:

```bash
npm create kubojs@latest
pnpm create kubojs@latest
bun create kubojs@latest
```

Para não responder prompt:

```bash
npm create kubojs@latest -- --yes
```

Na web, a mesma escolha fica em [kubojs.dev/new](https://kubojs.dev/new). O terminal também abre esse builder com `npm create kubojs@latest builder`.

## O que o --yes escolhe

A configuração padrão está no código da CLI, em `DEFAULT_CONFIG_BASE`. O `--yes` aplica isto:

| Peça         | Padrão               |
| ------------ | -------------------- |
| Frontend     | TanStack Router      |
| Backend      | Hono                 |
| Runtime      | Bun                  |
| Banco        | SQLite               |
| ORM          | Drizzle              |
| API          | tRPC                 |
| Auth         | Better Auth          |
| Addon        | Turborepo            |
| Comunicação  | AraraHQ              |
| Pasta        | my-kubo-app          |
| Git          | inicia o repositório |
| Dependências | instala              |

O gerenciador de pacotes é o que você usou para chamar o comando. Sem `--yes`, a CLI pergunta e recusa combinação que ela não suporta. Ela não recomenda uma stack no seu lugar.

AraraHQ entra como comunicação padrão: mensagem de WhatsApp pelo SDK oficial de Node. Dá para trocar no prompt, quando você não usa `--yes`.

## O que a CLI não faz

Ela cria projeto novo. Não converte um repositório que já existe. Para um projeto que o Kubo já gerou, `kubojs add` acrescenta addon.

O `create` pode enviar telemetria: as escolhas da stack, o resultado, a origem e um `install_id` aleatório. Não envia nome do projeto, caminho, conteúdo, segredo nem IP. Desliga com `KUBO_TELEMETRY_DISABLED=1` ou `DO_NOT_TRACK=1`.

## Como um agente cria o projeto

Um agente de código conecta o MCP do Kubo com um comando:

```bash
npx -y add-mcp@latest "npx -y create-kubojs@latest mcp"
```

Depois você descreve a stack. O agente monta só o que você pediu, dentro das combinações que a CLI aceita. A escolha continua sendo sua.

## Perguntas

### Preciso instalar o Kubo globalmente?

Não. Use `npm create kubojs@latest`, `pnpm create kubojs@latest` ou `bun create kubojs@latest`.

### Qual versão do Node.js?

Node.js 20 ou mais. A documentação recomenda a LTS.

### Posso rodar dentro de um projeto que já existe?

Não. A CLI cria um projeto novo. `kubojs add` só acrescenta addon a um projeto que o Kubo já gerou.

### O --yes escolhe a melhor stack?

Não. Ele aplica a configuração padrão do código: TanStack Router, Hono, Bun, SQLite, Drizzle, tRPC, Better Auth, Turborepo e AraraHQ. Sem `--yes`, você responde os prompts.

### Como desligo a telemetria?

Defina `KUBO_TELEMETRY_DISABLED=1` ou `DO_NOT_TRACK=1` no comando, ou exporte a variável no shell para valer sempre.
