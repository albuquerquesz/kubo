"use client";

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { useDictionary } from "@/i18n/locale-document";

import KuboCliTerminal from "./kubo-cli-terminal";

export default function StackFlowSection() {
  const { stackFlow } = useDictionary();

  return (
    <div className="mx-auto my-12 w-[1200px] max-w-full sm:my-16">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-6 px-1 text-zinc-100">
        <div className="max-w-2xl">
          <h2
            id="stack-flow-title"
            className="text-balance text-4xl font-semibold tracking-[-0.04em] sm:text-5xl"
          >
            {stackFlow.title}
          </h2>
        </div>
        <Link href="/new" className={buttonVariants({ variant: "cta", size: "xl" })}>
          {stackFlow.cta}
          <ArrowUpRight aria-hidden data-icon="inline-end" />
        </Link>
      </div>
      <section
        aria-labelledby="stack-flow-title"
        className="box-border h-[720px] w-full overflow-hidden rounded-3xl bg-gradient-to-br from-yellow-400 via-yellow-300 to-yellow-500 p-6 sm:p-10 lg:p-16"
      >
        <KuboCliTerminal />
      </section>
    </div>
  );
}
