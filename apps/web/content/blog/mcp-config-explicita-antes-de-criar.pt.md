# Criar projeto por MCP: o agente precisa decidir tudo antes de criar

Meta description (150 caracteres): Como um agente de código cria um projeto Kubo por MCP: planejar antes, informar cada escolha da stack e instalar as dependências em um passo separado.

Slug: mcp-config-explicita-antes-de-criar
Data de publicação: 2026-12-14

## Quando o agente cria o projeto sozinho

Você descreve o que quer, o agente conecta uma ferramenta por MCP e o projeto aparece no disco. Para funcionar bem, a ferramenta não pode depender de uma conversa de perguntas e respostas no terminal. Tudo precisa chegar de uma vez.

É assim que o Kubo se comporta quando roda como servidor MCP. A documentação mostra o comando para conectar o seu agente:

```bash
npx -y add-mcp@latest "npx -y create-kubojs@latest mcp"
```

## As ferramentas que o agente recebe

O servidor expõe seis tools:

- `bts_get_stack_guidance`, para orientar quando o pedido é ambíguo;
- `bts_get_schema`, para saber o formato exato da entrada;
- `bts_plan_project`, para planejar antes de criar;
- `bts_create_project`, para criar;
- `bts_plan_addons` e `bts_add_addons`, para planejar e adicionar addons a um projeto.

## Planejar antes de criar

O fluxo recomendado na documentação tem uma ordem simples: tirar a ambiguidade, pedir o schema, montar uma configuração completa, chamar `bts_plan_project` e só então `bts_create_project`. Com addons, a mesma lógica: `bts_plan_addons` antes de `bts_add_addons`.

Planejar primeiro custa pouco e evita criar uma pasta com uma combinação que não fecha.

## Config completa, sem preencher lacunas

Na criação, as tools esperam uma configuração completa e explícita, não um pedido parcial. O agente informa frontend, backend, runtime, banco, ORM, API, auth, pagamentos, addons, exemplos, setup de banco, deploy, git, gerenciador de pacotes e instalação.

Algumas regras da documentação mostram o espírito:

- `addons` e `examples` são listas explícitas, com `[]` quando nada foi pedido;
- `dbSetup`, `webDeploy` e `serverDeploy` precisam de resposta, mesmo que seja `none`;
- se o pedido continua ambíguo depois de ler a orientação, o agente resolve isso antes de planejar.

## Por que a instalação fica de fora

Na execução por MCP, o recomendado é criar com `install: false`. O motivo está na documentação: instalar dependências pode passar do tempo limite de clientes MCP comuns. Depois do scaffold, você roda `npm install`, `pnpm install` ou `bun install` em um passo separado.

## O que levar daqui

Uma ferramenta feita para agentes escolhe a clareza antes da conveniência: tudo explícito, plano antes da ação e passos longos fora da chamada. Esse desenho também ajuda quem lê a configuração depois, porque cada decisão está escrita.

O Kubo é gratuito e open source. Para montar a sua stack, o ponto de partida é o Stack Builder.
