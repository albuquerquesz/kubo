/** What every provider adapter receives: neutral, with no provider types. */
export type OutgoingEmail = {
  to: string[];
  subject: string;
  html: string;
  idempotencyKey?: string;
  headers?: Record<string, string>;
};

/** Provider-neutral result. Today only the message id is part of the contract. */
export type EmailSendResult = { id: string } | null;

/** One email provider. Adapters throw `EmailDeliveryError`; `transient` says whether another try or provider may help. */
export interface EmailSender {
  readonly name: string;
  send(email: OutgoingEmail): Promise<EmailSendResult>;
}

export class EmailDeliveryError extends Error {
  override readonly name = "EmailDeliveryError";

  // Not `ErrorOptions.cause`: Convex typechecks this package with `lib: ES2021`.
  constructor(
    message: string,
    readonly reason: unknown,
    /** True for timeout, 5xx and network errors. False for a 4xx the provider answered: retrying or switching would not help. */
    readonly transient = false,
  ) {
    super(message);
  }
}
