import { ArrowUpRight } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { cn } from "@/lib/utils";

import CopyInstallCommandButton from "./copy-install-command-button";
import DotMatrixBackdrop from "./dot-matrix-backdrop";

/** Yellow-field color overrides — both actions share `cta` + `xl` geometry/motion. */
const finalCtaPrimaryClassName =
  // Invert fill for contrast on the yellow final-CTA field.
  "bg-black text-white hover:bg-black/85 hover:ring-white/20 focus-visible:outline-white";

const finalCtaSecondaryClassName = cn(
  buttonVariants({ variant: "cta", size: "xl" }),
  "no-underline bg-white/20 text-white hover:bg-white/30 hover:ring-white/20 focus-visible:outline-white",
);

/** Final conversion CTA; yellow field, black dots, white copy. */
export default function FinalCtaDotMatrix({ locale }: { locale: Locale }) {
  const { finalCta } = getDictionary(locale);

  return (
    <section
      id="cta"
      aria-labelledby="final-cta-title"
      className="final-cta ui-scroll-target relative isolate min-h-[24rem] overflow-hidden border-b border-white/20 bg-[#c49314] text-white shadow-none"
    >
      <DotMatrixBackdrop />

      <div className="relative z-10 mx-auto flex min-h-[24rem] w-full max-w-[1200px] flex-col justify-center gap-6 py-20">
        <h2
          id="final-cta-title"
          className="ui-display max-w-[47.5rem] text-balance text-[clamp(2rem,3vw,3.5rem)] leading-[0.93] text-white"
        >
          {finalCta.titleLine1}
          <br />
          {finalCta.titleLine2}
        </h2>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <CopyInstallCommandButton confetti className={finalCtaPrimaryClassName} />
          <Link href="/new" className={finalCtaSecondaryClassName}>
            {finalCta.buildStack}
            <ArrowUpRight
              aria-hidden
              data-icon="inline-end"
              className="size-5 shrink-0 motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out motion-safe:group-hover/button:-translate-y-0.5 motion-safe:group-hover/button:translate-x-0.5"
            />
          </Link>
        </div>
      </div>
    </section>
  );
}
