import { blogCanonical, listBlogPosts } from "@/lib/blog";
import { source } from "@/lib/source";

export const revalidate = false;

export function GET() {
  const posts = listBlogPosts("pt");
  const english = listBlogPosts("en");
  const lines = [
    "# kubojs",
    "",
    "> CLI de código aberto que cria um projeto TypeScript novo. A pessoa escolhe frontend, backend, banco, ORM, API, auth e addons. Não há instalação global. Precisa de Node.js 20 ou mais.",
    "",
    "Fatos estáveis:",
    "",
    "- Site: https://kubojs.dev",
    "- Repositório: https://github.com/albuquerquesz/kubo",
    "- Pacote: https://www.npmjs.com/package/create-kubojs",
    "- Comandos: `npm create kubojs@latest`, `pnpm create kubojs@latest`, `bun create kubojs@latest`.",
    "- `npm create kubojs@latest -- --yes` pula os prompts e usa a configuração padrão do código: TanStack Router, Hono, runtime Bun, SQLite, Drizzle, tRPC, Better Auth, Turborepo e AraraHQ. O nome padrão da pasta é my-kubo-app. Git e instalação de dependências ficam ligados. O gerenciador de pacotes é o que chamou o comando.",
    "- Sem `--yes`, a CLI pergunta cada peça e valida se a combinação existe.",
    "- Montar a stack na web: https://kubojs.dev/new",
    "- Abrir o mesmo builder no terminal: `npm create kubojs@latest builder`",
    '- Agente de código, um comando: `npx -y add-mcp@latest "npx -y create-kubojs@latest mcp"`',
    "- A CLI cria projeto novo. `kubojs add` acrescenta addon a um projeto Kubo que já existe.",
    "- Telemetria do create desliga com `KUBO_TELEMETRY_DISABLED=1` ou `DO_NOT_TRACK=1`. O create não envia nome do projeto, caminho, conteúdo, segredo nem IP.",
    "",
    "## Blog",
    "",
    ...posts.map(
      (post) => `- [${post.title}](${blogCanonical(post.slug, "pt")}): ${post.description}`,
    ),
    ...english.map(
      (post) => `- [${post.title}](${blogCanonical(post.slug, "en")}): ${post.description}`,
    ),
    "",
    "## Docs",
    "",
    ...source.getPages().map((page) => {
      const url = new URL(page.url, "https://kubojs.dev").toString();
      const description = page.data.description ? `: ${page.data.description}` : "";
      return `- [${page.data.title}](${url})${description}`;
    }),
    "",
    "## Optional",
    "",
    "- [Documentação inteira em texto](https://kubojs.dev/llms-full.txt)",
    "",
  ];

  return new Response(lines.join("\n"), {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}
