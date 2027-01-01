import { ArrowUpRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { cn } from "@/lib/utils";

const panelAssets = {
  stackBuilder: { href: "/new", imageSrc: "/assets/kubo-bg-4.png" },
  documentation: { href: "/docs", imageSrc: "/assets/kubo-bg-3.png" },
  templates: { href: "/new", imageSrc: "/assets/kubo-templates.png" },
  integrations: { href: "/new", imageSrc: "/assets/kubo-bg.png" },
  sponsor: {
    href: "https://github.com/sponsors/albuquerquesz",
    imageSrc: "/assets/kubo-sponsor.png?v=2",
  },
} as const;

type PanelVariant = keyof typeof panelAssets;

function PanelDescription({ variant, locale }: { variant: PanelVariant; locale: Locale }) {
  const { panels } = getDictionary(locale);
  if (variant !== "stackBuilder") return panels[variant].description;

  return (
    <>
      {panels.stackBuilder.descriptionBefore}
      <span className="text-foreground">{panels.stackBuilder.descriptionHighlight}</span>
      {panels.stackBuilder.descriptionAfter}
    </>
  );
}

type CustomStackPanelProps = {
  locale: Locale;
  variant?: PanelVariant;
  sectionId?: string;
  titleId?: string;
  className?: string;
  showSideBorders?: boolean;
  showViewportTopRule?: boolean;
  showViewportBottomRule?: boolean;
};

export default function CustomStackPanel({
  locale,
  variant = "stackBuilder",
  sectionId = "builder",
  titleId = "custom-stack-title",
  className,
  showSideBorders = true,
  showViewportTopRule = true,
  showViewportBottomRule = true,
}: CustomStackPanelProps) {
  const { panels } = getDictionary(locale);
  const content = panels[variant];
  const features = variant === "sponsor" ? panels.sponsor.features : panels.features;
  const { href, imageSrc } = panelAssets[variant];
  const isExternal = href.startsWith("http");

  return (
    <section
      id={sectionId}
      aria-labelledby={titleId}
      className={cn(
        "custom-stack-panel ui-scroll-target mx-auto mt-12 mb-12 w-full min-w-0 max-w-[1240px] border-rule bg-background sm:mt-16 sm:mb-16 lg:mt-20 lg:mb-20",
        showSideBorders && "border-x",
        !showViewportTopRule && "custom-stack-panel--no-top-rule",
        !showViewportBottomRule && "custom-stack-panel--no-bottom-rule",
        className,
      )}
    >
      <div
        className={cn(
          "border-rule flex flex-col gap-4 border-b px-4 py-6 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-6 sm:py-7 lg:min-h-[6.5rem] lg:px-6 lg:py-6",
          !showViewportTopRule && "border-t",
        )}
      >
        <h2 id={titleId} className="ui-display text-[clamp(1.75rem,3.5vw,2.75rem)] leading-[0.95]">
          {content.title}
        </h2>
        <Link
          href={href}
          target={isExternal ? "_blank" : undefined}
          rel={isExternal ? "noreferrer" : undefined}
          className={cn(
            buttonVariants({ variant: "cta", size: "xl" }),
            "shrink-0 self-start sm:self-center",
          )}
        >
          {content.cta}
          <ArrowUpRight
            aria-hidden
            data-icon="inline-end"
            className="size-4 motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out motion-safe:group-hover/button:-translate-y-0.5 motion-safe:group-hover/button:translate-x-0.5"
          />
        </Link>
      </div>

      <div className="border-rule border-b px-4 py-6 sm:px-6 lg:px-6 lg:py-6">
        <p className="text-lg leading-snug text-muted-foreground lg:text-xl">
          <PanelDescription variant={variant} locale={locale} />
        </p>
      </div>

      <div className="min-w-0 px-4 py-6 sm:px-6 lg:px-6 lg:py-6">
        <div className="relative aspect-[1.9] min-h-[16rem] w-full min-w-0 max-w-full overflow-hidden bg-muted sm:min-h-0">
          <Image
            src={imageSrc}
            alt={content.imageAlt}
            fill
            sizes="(max-width: 640px) calc(100vw - 2rem), (max-width: 1024px) calc(100vw - 3rem), 100vw"
            className="object-cover object-center"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2 px-4 py-4 sm:px-6 lg:px-6">
        {features.map((feature) => (
          <span
            key={feature}
            className="bg-muted px-2 py-1 font-mono text-[0.625rem] text-muted-foreground uppercase tracking-[0.04em]"
          >
            {feature}
          </span>
        ))}
      </div>
    </section>
  );
}
