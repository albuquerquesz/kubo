# Template pronto ou stack montada: como escolher no Kubo

Meta description (144 caracteres): O que são os templates mern, pern, t3 e uniwind do Kubo, o que cada um traz e quando vale montar a stack peça por peça em vez de usar um atalho.

Slug: template-pronto-ou-stack-montada
Data de publicação: 2026-12-14

## Dois caminhos para o mesmo comando

No Kubo, você pode partir de um template pronto ou montar a stack peça por peça. A documentação lista a opção `--template` com cinco valores: `none` (sem template, o padrão), `mern`, `pern`, `t3` e `uniwind`.

```bash
kubojs --template t3
```

No Stack Builder, os mesmos atalhos aparecem como cards de preset.

## O que cada template traz

Pela configuração dos presets no código do Stack Builder:

- **T3:** Next.js, tRPC, Prisma, PostgreSQL e Better Auth, com Biome e Turborepo como addons.
- **PERN:** PostgreSQL, Express e React com TanStack Router, mais Drizzle, tRPC, Better Auth e Turborepo, com o exemplo de tarefas.
- **MERN:** MongoDB, Express e React com React Router, com Mongoose, oRPC, Better Auth e Turborepo. Esse card tem um aviso: o atalho ainda não passa no smoke test, e a documentação do card diz que dá para montar as mesmas peças sem ele.
- **Uniwind:** app nativo com Expo e Uniwind, sem serviços de backend.

## Quando um template ajuda

Um template ajuda quando o conjunto já é o que você queria. Você economiza as escolhas, e o nome da stack comunica a ideia ao time: quem ouve T3 já imagina o desenho geral.

## Quando montar peça por peça

Montar a stack vale quando uma parte do atalho não serve. Talvez você queira o PERN, mas com outra API, ou o T3 com outro banco. Nesse caso, o Stack Builder deixa trocar cada peça, e o comando copiado mostra as flags da sua escolha.

Antes de gravar qualquer arquivo, a opção `--dry-run` valida a configuração e a compatibilidade.

## Uma regra simples

Se o template cobre 90% do que você precisa e você aceita os outros 10%, use o template. Se você já sabe o que quer trocar, monte a stack.

O Kubo é gratuito e open source. O ponto de partida é o Stack Builder.
