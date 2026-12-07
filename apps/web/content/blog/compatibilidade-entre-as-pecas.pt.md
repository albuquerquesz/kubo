# Compatibilidade entre as peças: o trabalho que ninguém vê numa stack

Meta description (149 caracteres): Escolher banco, ORM, auth e deploy é fácil por separado. O difícil é a combinação. Veja onde a incompatibilidade se esconde e como conferir cedo.

Slug: compatibilidade-entre-as-pecas
Data de publicação: 2026-12-07

## Tudo começa com cada peça funcionando

Imagina que você escolheu um banco, um ORM, uma biblioteca de auth e uma plataforma de deploy. Cada uma tem uma documentação boa, e cada uma funciona sozinha.

Na hora de juntar, algo não encaixa. A versão do ORM não conversa com aquele driver. O auth espera um tipo de sessão que o backend não entrega. O deploy não roda o runtime que você escolheu. Nada disso estava escrito na página de ninguém.

## Por que a combinação é a parte difícil

Uma stack de seis peças não tem seis decisões, tem muito mais. Cada par de peças pode ter uma regra: funciona, funciona com ajuste, ou não funciona.

O problema é que essa informação mora em pouco lugar. A documentação de cada projeto fala do próprio projeto. O conhecimento de como eles se encontram vive em issues, em exemplos de terceiros e na experiência de quem já passou.

## Onde a incompatibilidade costuma se esconder

- **Versões.** Uma peça pede a versão nova de uma biblioteca que outra ainda não suporta.
- **Runtime.** Algo que roda no Node pode não rodar em outro ambiente de execução.
- **Tipos.** O TypeScript acusa um erro só quando as duas peças estão no mesmo projeto.
- **Plataforma de deploy.** Alguns recursos dependem do lugar onde o código roda.
- **Configuração.** Duas ferramentas querem mexer no mesmo arquivo.

## Como conferir cedo

A melhor defesa é testar a combinação inteira antes de escrever código de produto. Um roteiro curto:

1. Gere o projeto com as peças escolhidas.
2. Instale as dependências.
3. Rode a verificação de tipos.
4. Rode o build.

Se os quatro passos passam, a combinação ao menos se sustenta junto. Se algo falha, você descobriu no primeiro dia e não na terceira semana.

## Um exemplo

O Kubo é uma CLI pública para quem escreve TypeScript. No mapa de produto dele, o sucesso de quem usa é descrito em quatro passos: entender a filosofia, confiar na compatibilidade, montar a stack e começar.

Repare no segundo passo. Confiar na compatibilidade vem antes de montar a stack. É a admissão de que o trabalho invisível está aí.

O comando recomendado no README é:

```bash
bun create kubojs@latest
```

## O que fazer quando algo não encaixa

Quando uma combinação falha, resista à vontade de trocar tudo. Um caminho mais seguro:

1. Leia o erro inteiro, sem pular para a solução do primeiro resultado de busca.
2. Isole o par de peças que está brigando, testando uma de cada vez.
3. Procure se existe uma versão em que o par é suportado.
4. Se não existir, troque só uma das duas peças e rode o roteiro de novo.

Anote o que você descobriu. A próxima pessoa do time, ou você mesmo daqui a três meses, vai agradecer.

## Armadilhas comuns

- **Testar peça por peça.** Cada uma passa, e o conjunto falha.
- **Escolher por tutorial.** O tutorial usa as versões do dia em que foi escrito.
- **Deixar o deploy para o fim.** É onde mais combinações quebram.
- **Fixar tudo e nunca olhar.** Versão presa dá previsibilidade, mas precisa de revisão.
- **Culpar a ferramenta.** Antes, confira se o par de peças é suportado.

## Checklist

- Eu testei a combinação inteira, e não só cada peça?
- Gerei, instalei, verifiquei os tipos e rodei o build?
- O deploy faz parte do teste?
- Sei qual versão de cada peça estou usando?

## Fechando

Uma stack não é uma lista de ferramentas boas, é um conjunto que funciona junto. Quanto mais cedo você testa o conjunto, mais barato fica descobrir o que não encaixa.

## Para ler mais

- [Arquitetura por feature: organize o código por assunto, não por camada](https://albuquerquesz.com/article/arquitetura-por-feature)
- [Escolha de stack: decida em voz alta antes de instalar](https://albuquerquesz.com/article/escolha-de-stack-explicita)
