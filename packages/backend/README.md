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
- **`views`** são páginas abertas. **`visits`** são as aberturas que não vieram do próprio site. Recarregar a página conta de novo.
- **`sources`**: `direct` é acesso sem origem informada; `other` junta origens que não são um domínio público e as que passaram do limite diário.

Só contam páginas que estão no `sitemap.xml` (mais `/new/preview`). O cron `prepare page views` relê o sitemap a cada hora, então um artigo novo começa a contar em até uma hora, sem publicar o Convex de novo. Ele usa a variável `SITE_URL`.

Publique o Convex (`bun run deploy`) antes do site: sem o servidor, o envio falha em silêncio e nada é contado.
