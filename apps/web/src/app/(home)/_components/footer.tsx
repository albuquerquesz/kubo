import { formatDate } from "@kubojs/datetime";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";

import { CookiePreferencesButton } from "@/components/consent/cookie-consent-card";
import { NewsletterForm } from "@/components/newsletter-form";
import { defaultLocale, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { cn } from "@/lib/utils";

import FinalCtaDotMatrix from "./final-cta-dot-matrix";

export default function Footer({ locale = defaultLocale }: { locale?: Locale }) {
  const { footer } = getDictionary(locale);
  const footerGroups = [
    {
      label: footer.create,
      links: [
        { label: footer.builder, href: "/new" },
        { label: footer.docs, href: "/docs" },
      ],
    },
    {
      label: footer.explore,
      links: [
        { label: footer.blog, href: "/blog" },
        { label: footer.npm, href: "https://www.npmjs.com/package/create-kubojs" },
      ],
    },
    {
      label: footer.community,
      links: [
        { label: footer.discord, href: "https://discord.gg/ZYsbjpDaM5" },
        { label: footer.github, href: "https://github.com/albuquerquesz/kubo" },
      ],
    },
  ];

  return (
    <footer>
      <FinalCtaDotMatrix locale={locale} />

      <nav aria-label={footer.navAria} className="grid border-rule sm:grid-cols-2 lg:grid-cols-4">
        <div className="border-rule p-6 sm:p-8 lg:px-4 lg:py-20">
          <p id="newsletter-title" className="ui-kicker text-primary">
            {footer.newsletter}
          </p>
          <NewsletterForm
            id="footer-newsletter-email"
            className="mt-8"
            label={footer.emailLabel}
            placeholder={footer.emailPlaceholder}
            submitLabel={footer.subscribe}
          />
        </div>

        {footerGroups.map((group, index) => (
          <div
            key={group.label}
            className={cn(
              "border-rule p-6 not-last:border-b sm:p-8 sm:not-last:border-r sm:not-last:border-b-0 lg:p-12 lg:py-20",
              index === 0 && "sm:border-l",
            )}
          >
            <p className="ui-kicker text-primary">{group.label}</p>
            <ul className="mt-8 space-y-4">
              {group.links.map((link) => {
                const isExternal = link.href.startsWith("http");

                return (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      target={isExternal ? "_blank" : undefined}
                      rel={isExternal ? "noreferrer" : undefined}
                      className="group flex items-center justify-between gap-4 text-sm text-muted-foreground transition-colors duration-150 ease-out hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
                    >
                      {link.label}
                      <ArrowUpRight className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="grid border-rule border-t sm:grid-cols-2">
        <p className="ui-kicker flex min-h-16 items-center px-5 text-muted-foreground sm:px-8">
          © {formatDate(Date.now(), "year")} Kubo
        </p>
        <div className="ui-kicker flex min-h-16 items-center gap-6 border-rule px-5 text-muted-foreground sm:justify-end sm:border-l sm:px-8">
          <Link href="/docs/privacy" className="transition-colors hover:text-foreground">
            {footer.privacy}
          </Link>
          <CookiePreferencesButton className="ui-kicker cursor-pointer transition-colors hover:text-foreground" />
        </div>
      </div>
    </footer>
  );
}
