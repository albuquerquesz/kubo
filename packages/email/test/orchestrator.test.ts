import { describe, expect, mock, test } from "bun:test";

import { EmailOrchestrator } from "../src/orchestrator";
import { EmailDeliveryError, type EmailSender, type OutgoingEmail } from "../src/sender";

const email: OutgoingEmail = {
  to: ["dev@kubojs.dev"],
  subject: "Oi",
  html: "<p>Oi</p>",
  idempotencyKey: "key-1",
};

function sender(
  name: string,
  send: EmailSender["send"],
): EmailSender & { send: ReturnType<typeof mock> } {
  return { name, send: mock(send) } as never;
}

const down = () =>
  Promise.reject(new EmailDeliveryError("Resend rejected: 503", { statusCode: 503 }, true));
const rejected = () =>
  Promise.reject(new EmailDeliveryError("Resend rejected: 422", { statusCode: 422 }, false));
const ok = (id: string) => () => Promise.resolve({ id });

function build(primary: EmailSender, secondary?: EmailSender, now = { value: 0 }) {
  const log = mock((_message: string, _details: Record<string, unknown>) => {});
  const orchestrator = new EmailOrchestrator(primary, secondary, {
    retryDelayMs: 0,
    sleep: () => Promise.resolve(),
    now: () => now.value,
    log,
  });
  return { orchestrator, log, now };
}

describe("EmailOrchestrator", () => {
  test("uses the primary and does not touch the secondary when it works", async () => {
    const primary = sender("resend", ok("a"));
    const secondary = sender("backup", ok("b"));
    const { orchestrator } = build(primary, secondary);

    await expect(orchestrator.send(email)).resolves.toEqual({ id: "a" });
    expect(secondary.send).not.toHaveBeenCalled();
  });

  test("retries a transient failure on the same provider with the same email and key", async () => {
    let calls = 0;
    const primary = sender("resend", () => (++calls === 1 ? down() : Promise.resolve({ id: "a" })));
    const secondary = sender("backup", ok("b"));
    const { orchestrator } = build(primary, secondary);

    await expect(orchestrator.send(email)).resolves.toEqual({ id: "a" });
    expect(primary.send).toHaveBeenCalledTimes(2);
    expect(primary.send.mock.calls[1]?.[0]).toEqual(email);
    expect(secondary.send).not.toHaveBeenCalled();
  });

  test("switches to the secondary when the primary keeps failing, and logs why", async () => {
    const primary = sender("resend", down);
    const secondary = sender("backup", ok("b"));
    const { orchestrator, log } = build(primary, secondary);

    await expect(orchestrator.send(email)).resolves.toEqual({ id: "b" });
    expect(primary.send).toHaveBeenCalledTimes(2);
    expect(secondary.send).toHaveBeenCalledWith(email);
    expect(log).toHaveBeenCalledWith(
      "email provider failed, switching",
      expect.objectContaining({ from: "resend", to: "backup", reason: "Resend rejected: 503" }),
    );
  });

  test("does not retry or switch on a 4xx", async () => {
    const primary = sender("resend", rejected);
    const secondary = sender("backup", ok("b"));
    const { orchestrator } = build(primary, secondary);

    await expect(orchestrator.send(email)).rejects.toBeInstanceOf(EmailDeliveryError);
    expect(primary.send).toHaveBeenCalledTimes(1);
    expect(secondary.send).not.toHaveBeenCalled();
  });

  test("throws the last error when both providers are down", async () => {
    const { orchestrator } = build(sender("resend", down), sender("backup", down));
    await expect(orchestrator.send(email)).rejects.toBeInstanceOf(EmailDeliveryError);
  });

  test("without a secondary it retries the primary and then throws the same error type", async () => {
    const primary = sender("resend", down);
    const { orchestrator } = build(primary);

    await expect(orchestrator.send(email)).rejects.toBeInstanceOf(EmailDeliveryError);
    expect(primary.send).toHaveBeenCalledTimes(2);
  });

  test("opens the circuit after repeated failures, skips the primary, and tries it again after the cooldown", async () => {
    let healthy = false;
    const primary = sender("resend", () => (healthy ? Promise.resolve({ id: "a" }) : down()));
    const secondary = sender("backup", ok("b"));
    const { orchestrator, now } = build(primary, secondary);

    // Each send burns 2 attempts on the primary; the threshold is 3 failed sends.
    for (let i = 0; i < 3; i += 1) await orchestrator.send(email);
    const callsBefore = primary.send.mock.calls.length;

    await expect(orchestrator.send(email)).resolves.toEqual({ id: "b" });
    expect(primary.send).toHaveBeenCalledTimes(callsBefore);

    healthy = true;
    now.value += 31_000;
    await expect(orchestrator.send(email)).resolves.toEqual({ id: "a" });
  });
});
