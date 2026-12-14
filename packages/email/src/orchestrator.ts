import { EmailDeliveryError, type EmailSender, type OutgoingEmail } from "./sender";

export type EmailOrchestratorOptions = {
  /** Tries per provider on transient errors (the first one included). Default 2. */
  maxAttempts?: number;
  /** Wait before a retry, multiplied by the attempt number. Default 250 ms. */
  retryDelayMs?: number;
  /** Consecutive transient failures that open a provider's circuit. Default 3. */
  failureThreshold?: number;
  /** How long an open circuit is skipped before the provider is tried again. Default 30 s. */
  cooldownMs?: number;
  /** Receives why we retried or switched. Default: `console.warn`. */
  log?: (message: string, details: Record<string, unknown>) => void;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
};

type Circuit = { failures: number; openUntil: number };

/**
 * Sends through `primary` and, when the failure is transient (timeout, 5xx, network), falls back to `secondary`.
 * A 4xx is final: the email itself is the problem, so no retry and no switch. The circuit lives in memory,
 * per process. Idempotency stays with the key the caller already sets. Without `secondary` it only retries.
 */
export class EmailOrchestrator implements EmailSender {
  readonly name = "orchestrator";
  private readonly circuits = new Map<EmailSender, Circuit>();
  private readonly maxAttempts: number;
  private readonly retryDelayMs: number;
  private readonly failureThreshold: number;
  private readonly cooldownMs: number;
  private readonly log: NonNullable<EmailOrchestratorOptions["log"]>;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(
    private readonly primary: EmailSender,
    private readonly secondary?: EmailSender,
    options: EmailOrchestratorOptions = {},
  ) {
    this.maxAttempts = Math.max(1, options.maxAttempts ?? 2);
    this.retryDelayMs = options.retryDelayMs ?? 250;
    this.failureThreshold = options.failureThreshold ?? 3;
    this.cooldownMs = options.cooldownMs ?? 30_000;
    this.log = options.log ?? ((message, details) => console.warn(message, details));
    this.now = options.now ?? Date.now;
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  }

  async send(email: OutgoingEmail) {
    const senders = this.secondary ? [this.primary, this.secondary] : [this.primary];
    let last: EmailDeliveryError | undefined;

    for (const [index, sender] of senders.entries()) {
      const isLast = index === senders.length - 1;
      // An open circuit is skipped only when there is someone else to try.
      if (!isLast && this.isOpen(sender)) {
        this.log("email provider skipped: circuit open", { provider: sender.name });
        continue;
      }

      try {
        const result = await this.sendWithRetry(sender, email);
        this.circuits.delete(sender);
        return result;
      } catch (error) {
        if (!(error instanceof EmailDeliveryError) || !error.transient) throw error;
        last = error;
        this.recordFailure(sender);
        if (!isLast) {
          this.log("email provider failed, switching", {
            from: sender.name,
            to: senders[index + 1]?.name,
            reason: error.message,
          });
        }
      }
    }

    throw last ?? new EmailDeliveryError("No email provider available", undefined, true);
  }

  private async sendWithRetry(sender: EmailSender, email: OutgoingEmail) {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await sender.send(email);
      } catch (error) {
        const retry = error instanceof EmailDeliveryError && error.transient;
        if (!retry || attempt >= this.maxAttempts) throw error;
        this.log("email send failed, retrying", {
          provider: sender.name,
          attempt,
          reason: error.message,
        });
        await this.sleep(this.retryDelayMs * attempt);
      }
    }
  }

  private isOpen(sender: EmailSender): boolean {
    const circuit = this.circuits.get(sender);
    return circuit !== undefined && circuit.openUntil > this.now();
  }

  private recordFailure(sender: EmailSender) {
    const failures = (this.circuits.get(sender)?.failures ?? 0) + 1;
    const open = failures >= this.failureThreshold;
    this.circuits.set(sender, {
      failures: open ? 0 : failures,
      openUntil: open ? this.now() + this.cooldownMs : 0,
    });
  }
}
