import { kuboSurface } from "@kubojs/design";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";

import { BlogBody } from "@/components/blog/blog-body";
import { BlogFigure } from "@/components/blog/blog-figure";
import { NewsletterForm } from "@/components/newsletter-form";
import { blogCanonical, blogPath, extractBlogFaq, formatBlogDate, type BlogPost } from "@/lib/blog";

import Footer from "../../app/(home)/_components/footer";

export function BlogArticle({ post }: { post: BlogPost }) {
  return (
    <main lang={post.lang === "en" ? "en" : "pt-BR"} className="min-h-svh overflow-x-clip">
      <BlogJsonLd post={post} />
      <article className="mx-auto w-full max-w-4xl px-5 pb-16 pt-24 sm:px-8 sm:pt-28">
        <Link
          href="/blog"
          aria-label={post.lang === "en" ? "Back to the blog" : "Voltar ao blog"}
          className={kuboSurface.icon}
        >
          <ArrowLeft className="size-4" />
        </Link>
        <header className="mt-10">
          <p className="ui-kicker text-primary">{formatBlogDate(post.publishedOn, post.lang)}</p>
          <h1 className="ui-display mt-6 text-balance text-4xl sm:text-6xl">{post.title}</h1>
          <p className="mt-6 text-lg leading-8 text-muted-foreground">{post.description}</p>
          <Link
            href={blogPath(post.slug, post.lang === "en" ? "pt" : "en")}
            hrefLang={post.lang === "en" ? "pt-BR" : "en"}
            lang={post.lang === "en" ? "pt-BR" : "en"}
            className="mt-4 inline-block text-sm text-primary underline underline-offset-4"
          >
            {post.lang === "en" ? "Ler em português" : "Read in English"}
          </Link>
        </header>
        <div className="mt-10">
          <BlogFigure slug={post.slug} lang={post.lang} />
        </div>
        <div className="mt-12">
          <BlogBody markdown={post.body} />
        </div>
        <section
          className={`${kuboSurface.panel} mt-16 p-6 sm:p-8`}
          aria-labelledby="article-newsletter"
        >
          <p className="ui-kicker text-primary">Newsletter</p>
          <h2 id="article-newsletter" className="mt-4 text-2xl font-semibold tracking-[-0.04em]">
            {post.lang === "en" ? "Get the next note" : "Receba a próxima nota"}
          </h2>
          <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground">
            {post.lang === "en"
              ? "Releases and short notes, only when there is something new."
              : "Lançamentos e notas curtas, só quando houver algo novo."}
          </p>
          <NewsletterForm
            id="article-newsletter-email"
            className="mt-6"
            label={post.lang === "en" ? "Your email" : "Seu email"}
            placeholder={post.lang === "en" ? "you@example.com" : "voce@exemplo.com"}
            submitLabel={post.lang === "en" ? "Join" : "Entrar"}
          />
        </section>
      </article>
      <Footer locale={post.lang === "en" ? "en-US" : "pt-BR"} />
    </main>
  );
}

function BlogJsonLd({ post }: { post: BlogPost }) {
  const url = blogCanonical(post.slug, post.lang);
  const faqs = extractBlogFaq(post.body);
  const graph: Record<string, unknown>[] = [
    {
      "@type": "BlogPosting",
      headline: post.title,
      description: post.description,
      datePublished: post.publishedOn,
      inLanguage: post.lang === "en" ? "en" : "pt-BR",
      mainEntityOfPage: url,
      url,
      author: { "@type": "Organization", name: "kubojs", url: "https://kubojs.dev" },
      publisher: {
        "@type": "Organization",
        name: "kubojs",
        url: "https://kubojs.dev",
        logo: {
          "@type": "ImageObject",
          url: "https://kubojs.dev/assets/kubo-mark.png",
        },
      },
    },
  ];
  if (faqs.length > 0) {
    graph.push({
      "@type": "FAQPage",
      url,
      mainEntity: faqs.map((item) => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: { "@type": "Answer", text: item.answer },
      })),
    });
  }
  const json = JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(
    /</g,
    "\\u003c",
  );
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}
