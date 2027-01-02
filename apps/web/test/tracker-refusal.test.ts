import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";

import { stopWithoutConsent } from "../src/lib/builder-replay";
import { writeConsent } from "../src/lib/consent";
import { gateTracker } from "../src/lib/tracker-gate";

const TRACKER = "https://tracker.example";
const originals = ["window", "navigator"].map((name) => ({
  name,
  descriptor: Object.getOwnPropertyDescriptor(globalThis, name),
}));

const send = mock((_url: RequestInfo | URL) => Promise.resolve(new Response("ok")));
const beacon = mock((_url: string | URL) => true);
const answers = new Map<string, string>();
const browserWindow = Object.assign(new EventTarget(), {
  fetch: send,
  localStorage: {
    getItem: (key: string) => answers.get(key) ?? null,
    setItem: (key: string, value: string) => answers.set(key, value),
  },
});
const browserNavigator = { sendBeacon: beacon };

beforeEach(() => {
  send.mockClear();
  beacon.mockClear();
  for (const [name, value] of Object.entries({
    window: browserWindow,
    navigator: browserNavigator,
  })) {
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  }
});

afterEach(() => {
  for (const { name, descriptor } of originals) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    if (!descriptor) Reflect.deleteProperty(globalThis, name);
  }
});

describe("tracker gate", () => {
  test("lets trackers through only while the visitor accepts", async () => {
    writeConsent("granted");
    gateTracker(`${TRACKER}/api`);
    await window.fetch(`${TRACKER}/e`);
    navigator.sendBeacon(`${TRACKER}/b`);
    expect(send).toHaveBeenCalledTimes(1);
    expect(beacon).toHaveBeenCalledTimes(1);

    writeConsent("denied");
    expect((await window.fetch(`${TRACKER}/e`)).ok).toBe(false);
    await window.fetch(new URL(`${TRACKER}/e`));
    await window.fetch(new Request(`${TRACKER}/e`));
    expect(navigator.sendBeacon(`${TRACKER}/b`)).toBe(true);
    expect(send).toHaveBeenCalledTimes(1);
    expect(beacon).toHaveBeenCalledTimes(1);

    writeConsent("granted");
    await window.fetch(`${TRACKER}/e`);
    expect(send).toHaveBeenCalledTimes(2);
  });

  test("never touches other requests", async () => {
    gateTracker(TRACKER);
    writeConsent("denied");
    await window.fetch("/api/search");
    await window.fetch("https://convex.example/page-views");
    navigator.sendBeacon("https://tracker.example.com/b");
    expect(send).toHaveBeenCalledTimes(2);
    expect(beacon).toHaveBeenCalledTimes(1);
  });
});

describe("PostHog refusal", () => {
  function fakePostHog() {
    const calls: string[] = [];
    return {
      calls,
      opt_out_capturing: () => void calls.push("opt out"),
      stopSessionRecording: () => void calls.push("stop recording"),
    };
  }

  test("stops on any page, dropping the recording instead of flushing it", () => {
    writeConsent("granted");
    const posthog = fakePostHog();
    stopWithoutConsent(posthog);
    expect(posthog.calls).toEqual([]);

    writeConsent("denied");
    expect(posthog.calls).toEqual(["opt out", "stop recording"]);
  });

  test("stops right away when the refusal came while it was loading", () => {
    writeConsent("denied");
    const posthog = fakePostHog();
    stopWithoutConsent(posthog);
    expect(posthog.calls).toEqual(["opt out", "stop recording"]);
  });
});
