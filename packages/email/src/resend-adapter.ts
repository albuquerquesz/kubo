import { toPlainText } from "react-email";
import { Resend } from "resend";

import { EmailDeliveryError, type EmailSender, type OutgoingEmail } from "./sender";

type ResendAdapterOptions = {
  apiKey: () => string;
  from: () => string;
};

/**
 * Network errors (no status, `application_error`), 408 and 5xx are worth another try. A named API error
 * without a status (`validation_error`, `invalid_api_key`...) and any other 4xx are the provider saying no.
 */
function isTransient(error: { statusCode: number | null; name: string }): boolean {
  if (error.statusCode == null) return error.name === "application_error";
  return error.statusCode === 408 || error.statusCode >= 500;
}

/**
 * Resend behind `EmailSender`. The client is created on first send so importing this module
 * (Convex push analysis, tests) needs no API key.
 */
export function createResendSender({ apiKey, from }: ResendAdapterOptions): EmailSender {
  let client: Resend | undefined;

  return {
    name: "resend",
    async send({ idempotencyKey, ...email }: OutgoingEmail) {
      client ??= new Resend(apiKey());
      const result = await client.emails
        .send({ from: from(), text: toPlainText(email.html), ...email }, { idempotencyKey })
        .catch((reason: unknown) => {
          throw new EmailDeliveryError(
            `Resend request failed: ${reason instanceof Error ? reason.message : String(reason)}`,
            reason,
            true,
          );
        });

      if (result.error) {
        throw new EmailDeliveryError(
          `Resend rejected the email: ${result.error.message}`,
          result.error,
          isTransient(result.error),
        );
      }

      return result.data;
    },
  };
}
