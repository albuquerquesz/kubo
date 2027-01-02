# @kubojs/backend

Funções do Convex usadas pelo site e pela CLI.

## Contagem anônima de visitas

O site envia `{ path, source }` para `POST /page-views` a cada página aberta. O Convex guarda só totais por dia (fuso de São Paulo) na tabela `pageViewDays`. Não há cookie, identificador, IP, user agent nem horário do acesso.

Para ver os números (só quem administra o projeto no Convex consegue):

```bash
cd packages/backend
bunx convex run --prod pageViews:report '{"days": 7}'
```

- `days` vai de 1 a 90; sem ele, são 30 dias.
- **`views`** são páginas abertas. **`visits`** são as aberturas que não vieram do próprio site. Recarregar ou voltar para a página soma em `views`, não em `visits`.
- **`sources`**: nomes fixos da lista `KNOWN_SOURCES` (`shared/page-views.ts`), como `google`, `github` e `chatgpt`. `direct` é acesso sem origem informada; `other` junta todos os outros sites, sem guardar o endereço.
- **`capped: true`** em um dia: uma das 8 partes do dia chegou a 250 envios (cerca de 2.000 no total) e parou de contar. Os números desse dia, e as somas que o incluem, são um mínimo, não o valor real.

Só contam páginas que estão no `sitemap.xml` (mais `/new/preview`). O cron `prepare page views` relê o sitemap a cada hora, então um artigo novo começa a contar em até uma hora, sem publicar o Convex de novo. Ele usa a variável `SITE_URL`.

Publique o Convex (`bun run deploy`) antes do site: sem o servidor, o envio falha em silêncio e nada é contado.
