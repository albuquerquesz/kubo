import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";

import { createConsentedLoader, postHogUrls, stopWithoutConsent } from "../src/lib/builder-replay";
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
  location: { origin: "https://kubojs.dev" },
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
    gateTracker(TRACKER);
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

describe("tracker proxied by the site", () => {
  const login = "https://kubojs.dev/api/auth/session";

  test("does not block the site when the tracker is at its root", async () => {
    gateTracker("https://kubojs.dev");
    gateTracker("https://kubojs.dev/");
    writeConsent("denied");
    await window.fetch(login);
    navigator.sendBeacon("https://kubojs.dev/page-views");
    expect(send).toHaveBeenCalledTimes(1);
    expect(beacon).toHaveBeenCalledTimes(1);
  });

  test("blocks only the tracker's own path", async () => {
    gateTracker("https://kubojs.dev/ingest");
    writeConsent("denied");
    await window.fetch("https://kubojs.dev/ingest/e/");
    expect(send).not.toHaveBeenCalled();
    await window.fetch(login);
    await window.fetch("https://kubojs.dev/ingestion");
    expect(send).toHaveBeenCalledTimes(2);
  });
});

describe("PostHog addresses", () => {
  test("include the host that serves settings and scripts", () => {
    const us = ["https://us.i.posthog.com", "https://us-assets.i.posthog.com"];
    expect(postHogUrls()).toEqual(us);
    expect(postHogUrls("https://app.posthog.com")).toEqual(us);
    expect(postHogUrls("https://eu.i.posthog.com/")).toEqual([
      "https://eu.i.posthog.com",
      "https://eu-assets.i.posthog.com",
    ]);
  });

  test("never guess from a lookalike or custom host", () => {
    for (const host of ["https://us.i.posthog.com.evil.com", "https://kubojs.dev/ingest"]) {
      expect(postHogUrls(host)).toEqual([host]);
    }
  });

  test("are all blocked after a refusal, but not lookalikes", async () => {
    postHogUrls().forEach(gateTracker);
    writeConsent("denied");
    await window.fetch("https://us-assets.i.posthog.com/array/key/config");
    await window.fetch("https://us.i.posthog.com/e/");
    expect(send).not.toHaveBeenCalled();
    await window.fetch("https://us-assets.i.posthog.com.evil.com/array");
    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe("loading PostHog", () => {
  test("starts nothing after a refusal while loading, and works if accepted again", async () => {
    const start = mock(() => "client");
    const downloads: (() => void)[] = [];
    const load = createConsentedLoader(
      () => new Promise<() => string>((resolve) => downloads.push(() => resolve(start))),
    );

    writeConsent("granted");
    const first = load();
    writeConsent("denied");
    downloads[0]?.();
    expect(await first).toBeNull();
    expect(start).not.toHaveBeenCalled();

    writeConsent("granted");
    const second = load();
    downloads[1]?.();
    expect(await second).toBe("client");
    expect(await load()).toBe("client");
    expect(start).toHaveBeenCalledTimes(1);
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
