import { env } from "@kubojs/env/server";
import { createElement } from "react";
import { render } from "react-email";

import { MagicLinkEmail } from "./magic-link-email";
import { EmailOrchestrator } from "./orchestrator";
import { ReleaseChangelogEmail } from "./release-changelog-email";
import { createResendSender } from "./resend-adapter";
import { EmailDeliveryError, type EmailSender, type OutgoingEmail } from "./sender";
import type { ReleaseChangelogEmailProps } from "./types";

export { EmailDeliveryError, EmailOrchestrator, createResendSender };
export type { EmailSender, OutgoingEmail };

export type SendReleaseChangelogEmail = {
  release: ReleaseChangelogEmailProps;
  to: string | string[];
  subject?: string;
  idempotencyKey?: string;
  /** One-click unsubscribe URL (RFC 8058), sent as `List-Unsubscribe` headers. */
  unsubscribeUrl?: string;
};

// One orchestrator for the process. No secondary provider is configured yet: pass it as the second argument.
export const emailSender: EmailSender = new EmailOrchestrator(
  createResendSender({ apiKey: () => env.RESEND_API_KEY, from: () => env.EMAIL_FROM }),
);

function unsubscribeHeaders(url: string | undefined): Record<string, string> | undefined {
  if (!url) return undefined;
  return {
    "List-Unsubscribe": `<${url}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}

function sendEmail(email: OutgoingEmail) {
  return emailSender.send(email);
}

export async function mail(input: SendReleaseChangelogEmail) {
  return sendEmail({
    to: Array.isArray(input.to) ? input.to : [input.to],
    subject:
      input.subject ?? `KuboJS ${input.release.version}: o que mudou e o que você pode usar agora.`,
    html: await render(createElement(ReleaseChangelogEmail, input.release)),
    idempotencyKey: input.idempotencyKey,
    headers: unsubscribeHeaders(input.unsubscribeUrl),
  });
}

export type SendMagicLinkEmail = {
  to: string;
  url: string;
};

/** Resend caps idempotency keys at 256 chars; magic-link URLs carry a long token, so hash them. */
async function magicLinkIdempotencyKey(url: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(url));
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0"));
  return `magic-link:${hex.join("")}`;
}

export async function sendMagicLinkEmail(input: SendMagicLinkEmail) {
  return sendEmail({
    to: [input.to],
    subject: "Seu link de acesso ao Kubo",
    html: await render(createElement(MagicLinkEmail, { url: input.url })),
    idempotencyKey: await magicLinkIdempotencyKey(input.url),
  });
}
