export const dynamic = "force-static";

import { api } from "@kubojs/backend/convex/_generated/api";
import { fetchQuery } from "convex/nextjs";
import type { Metadata } from "next";

import CommunityLinksSection from "./_components/community-links-section";
import CustomStackPanel from "./_components/custom-stack-panel";
import Footer from "./_components/footer";
import HeroSection from "./_components/hero-section";
import LogoMarquee from "./_components/logo-marquee";
import StackFlowSection from "./_components/stack-flow-section";
import Testimonials from "./_components/testimonials";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

const softwareJsonLd = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "kubojs",
  applicationCategory: "DeveloperApplication",
  operatingSystem: "Windows, macOS, Linux",
  url: "https://kubojs.dev",
  installUrl: "https://www.npmjs.com/package/create-kubojs",
  description:
    "CLI de código aberto para criar um projeto TypeScript novo. A pessoa escolhe frontend, backend, banco, ORM, API, auth e addons. Nada é instalado globalmente.",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
}).replace(/</g, "\\u003c");

export default async function HomePage() {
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
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: softwareJsonLd }} />
      <HeroSection />
      <LogoMarquee />
      <StackFlowSection />
      <CustomStackPanel className="mb-0 sm:mb-0 lg:mb-0" showViewportBottomRule={false} />
      <CustomStackPanel
        variant="documentation"
        sectionId="documentation"
        titleId="custom-stack-title-secondary"
        className="mt-0 mb-0 sm:mt-0 sm:mb-0 lg:mt-0 lg:mb-0"
        showSideBorders
        showViewportTopRule={false}
        showViewportBottomRule={false}
      />
      <CustomStackPanel
        variant="templates"
        sectionId="templates"
        titleId="custom-stack-title-templates"
        className="mt-0 mb-0 sm:mt-0 sm:mb-0 lg:mt-0 lg:mb-0"
        showSideBorders
        showViewportTopRule={false}
        showViewportBottomRule={false}
      />
      <CustomStackPanel
        variant="sponsor"
        sectionId="sponsor"
        titleId="custom-stack-title-sponsor"
        className="mt-0 mb-0 sm:mt-0 sm:mb-0 lg:mt-0 lg:mb-0"
        showSideBorders
        showViewportTopRule={false}
        showViewportBottomRule={false}
      />
      <CustomStackPanel
        variant="integrations"
        sectionId="integrations-panel"
        titleId="custom-stack-title-integrations"
        className="mt-0 sm:mt-0 lg:mt-0"
        showSideBorders
        showViewportTopRule={false}
      />
      <CommunityLinksSection />
      <Testimonials tweets={tweets} videos={videos} />
      <Footer />
    </main>
  );
}
