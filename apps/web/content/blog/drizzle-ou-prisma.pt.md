# Drizzle ou Prisma: qual escolher em 2027

Meta description (148 caracteres): Drizzle ou Prisma em 2027: quando usar cada um, o que muda com o Prisma 8, o que testamos com SQLite e como gerar um projeto TypeScript com os dois.

Slug: drizzle-ou-prisma
Data de publicação: 2027-01-01

## A resposta curta

Escolha **Drizzle** se você quer escrever consultas próximas do SQL e declarar o schema em TypeScript, sem etapa de geração de cliente.

Escolha **Prisma** se você prefere descrever os modelos em um arquivo próprio e consultar por um cliente gerado a partir dele.

Antes de instalar o Prisma, decida a versão. O Prisma 8 saiu em 22 de dezembro de 2026 e muda o arquivo de modelos, os comandos e as consultas. `npm install prisma` já traz a versão 8. Se você segue um tutorial feito para o Prisma 7, instale `prisma@7`.

## Lado a lado

| Ponto                             | Drizzle 0.45                                          | Prisma 7                           | Prisma 8                                                            |
| --------------------------------- | ----------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------- |
| Onde ficam os modelos             | Arquivos TypeScript                                   | `schema.prisma`                    | `contract.prisma` ou `contract.ts`                                  |
| Depois de mudar o modelo          | Aplicar no banco                                      | Gerar o cliente e aplicar no banco | `contract emit`, planejar e aplicar a migração                      |
| Situação em 1º de janeiro de 2027 | Versão estável atual; a 1.0 está em release candidate | Correções até 22 de junho de 2028  | Versão atual; PostgreSQL pronto, outros bancos em acesso antecipado |

## A mesma consulta nos dois

Buscar usuários com suas sessões, nos projetos que geramos para este artigo. No Drizzle:

```ts
const users = await db.query.user.findMany({ with: { sessions: true } });
```

No Prisma 7:

```ts
const users = await prisma.user.findMany({ include: { sessions: true } });
```

No Drizzle, você também pode usar a API parecida com SQL, com `select`, `from` e `leftJoin`, descrita na [visão geral oficial](https://orm.drizzle.team/docs/overview).

## O que muda com o Prisma 8

Segundo a [página de status das versões](https://www.prisma.io/docs/orm/release-status):

- A ferramenta de linha de comando da versão 8 não lê `schema.prisma` e não tem `generate`, `migrate dev` nem `db push`.
- Exige Node.js 22.18 ou mais na linha 22, 24.11 ou mais na linha 24, ou 26 em diante, além de TypeScript 5.9 ou mais.
- Alguns recursos do Prisma 7 ainda não existem, como filtro dentro de coluna JSON e `upsert` aninhado.

Pela [lista de bancos suportados](https://www.prisma.io/docs/orm/supported-databases), o PostgreSQL está em disponibilidade geral. MySQL, MariaDB, SQLite e MongoDB estão em acesso antecipado. SQL Server e CockroachDB ainda precisam do Prisma 7.

Para continuar no Prisma 7:

```bash
npm install --save-dev prisma@7
npm install @prisma/client@7
```

## E o Drizzle 1.0

A versão estável no npm é a 0.45.4. A 1.0 está em release candidate, e a documentação já mostra várias instalações com `@rc`. Confira a versão antes de copiar um comando. Quem atualizar precisa converter a pasta de migrações e revisar mudanças de código, descritas no [guia de atualização](https://orm.drizzle.team/docs/upgrade-v1).

## Quando escolher cada um

- Projeto novo em SQLite ou MySQL: Drizzle 0.45 ou Prisma 7 evitam depender de uma biblioteca em acesso antecipado.
- Projeto novo em PostgreSQL e disposição para adotar uma versão recém-lançada: vale avaliar o Prisma 8.
- Time que já usa Prisma 7 em produção: não há pressa. Fixe a versão 7 e planeje a mudança com o guia oficial.
- Time à vontade com SQL: o Drizzle fica mais perto do que vocês já sabem.
- MongoDB: o Drizzle não entra. O Kubo oferece Mongoose ou Prisma, e com Prisma ele ainda instala a versão 6.19.3. Segundo a Prisma, a 6 deixou de receber atualizações em 19 de novembro de 2026. Para projeto novo, prefira Mongoose, ou avalie o Prisma 8, em que o MongoDB está em acesso antecipado.

Não comparamos desempenho. Se isso decide a escolha, meça com as suas consultas e o seu banco.

## Como testar os dois no Kubo

O [Stack Builder](/new) gera projetos com Drizzle ou Prisma. Em 1º de janeiro de 2027, o Kubo 0.7.2 instala Drizzle 0.45 ou, em bancos SQL, Prisma 7. Ele ainda não instala o Prisma 8.

```bash
npm create kubojs@latest app-drizzle -- --database sqlite --orm drizzle
npm create kubojs@latest app-prisma -- --database sqlite --orm prisma
```

O `--` faz o npm entregar as opções ao Kubo. Sem `--yes`, responda o que o terminal perguntar.

Testamos os dois em SQLite com backend Hono, runtime Bun, gerenciador Bun, tRPC, Better Auth e Turborepo: o projeto instalou, o `db:push` deixou o banco igual ao schema, o `check-types` passou e a consulta acima rodou. No Prisma, rodamos também o `db:generate`. Não testamos os comandos com `npm` acima em modo interativo, nem PostgreSQL e MySQL com um servidor de verdade.

No projeto com Prisma 7, o terminal pode sugerir atualizar para a versão mais nova. Não faça isso sem planejar: com o Prisma 8, `prisma generate` falha.

## Perguntas

### O Prisma 7 vai parar de funcionar?

Não. Segundo a Prisma, a versão 7 recebe correções de bugs e de segurança até 22 de junho de 2028.

### Posso trocar de ORM depois?

Pode, mas é trabalho manual: o schema, as consultas e o histórico de migrações mudam. O Kubo cria o projeto e não converte um ORM em outro.

### Qual o Kubo usa por padrão?

Drizzle. É o que a opção `--yes` aplica.
