import { api } from "@kubojs/backend/convex/_generated/api";
import { fetchQuery } from "convex/nextjs";

import type { Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";

import CommunityLinksSection from "./community-links-section";
import CustomStackPanel from "./custom-stack-panel";
import Footer from "./footer";
import HeroSection from "./hero-section";
import LogoMarquee from "./logo-marquee";
import StackFlowSection from "./stack-flow-section";
import Testimonials from "./testimonials";

function softwareJsonLd(locale: Locale): string {
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "kubojs",
    applicationCategory: "DeveloperApplication",
    operatingSystem: "Windows, macOS, Linux",
    url: "https://kubojs.dev",
    installUrl: "https://www.npmjs.com/package/create-kubojs",
    description: getDictionary(locale).meta.softwareDescription,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  }).replace(/</g, "\\u003c");
}

/** The home in one language. Each language has its own static route. */
export default async function HomePage({ locale }: { locale: Locale }) {
  const [tweetsResult, videosResult] = await Promise.allSettled([
    fetchQuery(api.testimonials.getTweets),
    fetchQuery(api.testimonials.getVideos),
  ]);
  const fetchedTweets = tweetsResult.status === "fulfilled" ? tweetsResult.value : [];
  const fetchedVideos = videosResult.status === "fulfilled" ? videosResult.value : [];
  const videos = fetchedVideos.map((v) => ({
    embedId: v.embedId,
    title: v.title,
  }));
  const tweets = fetchedTweets.map((t) => ({ tweetId: t.tweetId }));

  return (
    <main className="min-h-svh overflow-x-clip">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: softwareJsonLd(locale) }}
      />
      <HeroSection />
      <LogoMarquee />
      <StackFlowSection />
      <CustomStackPanel
        locale={locale}
        className="mb-0 sm:mb-0 lg:mb-0"
        showViewportBottomRule={false}
      />
      <CustomStackPanel
        locale={locale}
        variant="documentation"
        sectionId="documentation"
        titleId="custom-stack-title-secondary"
        className="mt-0 mb-0 sm:mt-0 sm:mb-0 lg:mt-0 lg:mb-0"
        showSideBorders
        showViewportTopRule={false}
        showViewportBottomRule={false}
      />
      <CustomStackPanel
        locale={locale}
        variant="templates"
        sectionId="templates"
        titleId="custom-stack-title-templates"
        className="mt-0 mb-0 sm:mt-0 sm:mb-0 lg:mt-0 lg:mb-0"
        showSideBorders
        showViewportTopRule={false}
        showViewportBottomRule={false}
      />
      <CustomStackPanel
        locale={locale}
        variant="sponsor"
        sectionId="sponsor"
        titleId="custom-stack-title-sponsor"
        className="mt-0 mb-0 sm:mt-0 sm:mb-0 lg:mt-0 lg:mb-0"
        showSideBorders
        showViewportTopRule={false}
        showViewportBottomRule={false}
      />
      <CustomStackPanel
        locale={locale}
        variant="integrations"
        sectionId="integrations-panel"
        titleId="custom-stack-title-integrations"
        className="mt-0 sm:mt-0 lg:mt-0"
        showSideBorders
        showViewportTopRule={false}
      />
      <CommunityLinksSection locale={locale} />
      <Testimonials tweets={tweets} videos={videos} />
      <Footer locale={locale} />
    </main>
  );
}
