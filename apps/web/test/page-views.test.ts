import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";

import { CONSENT_STORAGE_KEY } from "../src/lib/consent";
import { createPageViewCounter } from "../src/lib/page-views";

const ENDPOINT = "https://convex.example/page-views";
const CHROME = "Mozilla/5.0 (X11; Linux x86_64) Chrome/140.0.0.0 Safari/537.36";
const GOOGLEBOT = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
const originals = ["window", "navigator", "document", "fetch", "performance"].map((name) => ({
  name,
  descriptor: Object.getOwnPropertyDescriptor(globalThis, name),
}));

type Visitor = {
  hostname?: string;
  referrer?: string;
  consent?: string;
  navigator?: object;
  /** Navigation type reported by the browser. */
  load?: string;
  hidden?: boolean;
};

const send = mock((_url: string, _init: RequestInit) => Promise.resolve(new Response()));
const forbidden = mock(() => {});
const location = { hostname: "", pathname: "/" };

function visit({
  hostname = "kubojs.dev",
  referrer = "",
  consent,
  navigator,
  load = "navigate",
  hidden = false,
}: Visitor = {}) {
  Object.assign(location, { hostname, pathname: "/" });
  const localStorage = {
    getItem: (key: string) => (key === CONSENT_STORAGE_KEY ? (consent ?? null) : null),
    setItem: forbidden,
    removeItem: forbidden,
  };
  const document = Object.assign(new EventTarget(), {
    referrer,
    visibilityState: hidden ? "hidden" : "visible",
  });
  Object.defineProperty(document, "cookie", {
    get: () => forbidden(),
    set: () => forbidden(),
  });
  const values = {
    window: { location, localStorage },
    navigator: { userAgent: CHROME, doNotTrack: null, webdriver: false, ...navigator },
    document,
    fetch: send,
    performance: { getEntriesByType: () => [{ type: load }] },
  };
  for (const [name, value] of Object.entries(values)) {
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  }
  return createPageViewCounter(ENDPOINT);
}

function show() {
  Object.assign(document, { visibilityState: "visible" });
  document.dispatchEvent(new Event("visibilitychange"));
}

function sentBodies(): unknown[] {
  return send.mock.calls.map(([, init]) => JSON.parse(String(init.body)));
}

describe("page view counter", () => {
  beforeEach(() => {
    send.mockClear();
    forbidden.mockClear();
  });

  afterEach(() => {
    for (const { name, descriptor } of originals) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      if (!descriptor) Reflect.deleteProperty(globalThis, name);
    }
  });

  test("sends only the path and the source name, without cookies or referrer", () => {
    const count = visit({ referrer: "https://www.google.com/search?q=segredo" });
    location.pathname = "/blog/drizzle-ou-prisma";
    count();

    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]).toEqual([
      ENDPOINT,
      {
        method: "POST",
        body: '{"path":"/blog/drizzle-ou-prisma","source":"google"}',
        keepalive: true,
        credentials: "omit",
        referrerPolicy: "no-referrer",
        priority: "low",
      },
    ]);
  });

  test("counts client-side navigation as internal and ignores repeated calls", () => {
    const count = visit();
    count();
    count();
    location.pathname = "/blog";
    count();
    location.pathname = "/";
    count();

    expect(sentBodies()).toEqual([
      { path: "/", source: "direct" },
      { path: "/blog", source: "internal" },
      { path: "/", source: "internal" },
    ]);
  });

  test.each(["reload", "back_forward"])("does not repeat the first visit on %s", (load) => {
    const count = visit({ referrer: "https://www.google.com/", load });
    count();
    expect(sentBodies()).toEqual([{ path: "/", source: "internal" }]);
  });

  test("waits until a hidden or prerendered page is seen, and counts it once", () => {
    const count = visit({ referrer: "https://www.google.com/", hidden: true });
    count();
    count();
    expect(send).not.toHaveBeenCalled();

    show();
    show();
    expect(sentBodies()).toEqual([{ path: "/", source: "google" }]);
  });

  test("never sends the address of an unknown site", () => {
    visit({ referrer: "https://acme-corp.slack.com/archives/1" })();
    expect(sentBodies()).toEqual([{ path: "/", source: "other" }]);
  });

  test("never sends addresses outside the public sections", () => {
    const count = visit();
    location.pathname = "/reset/token-123";
    count();
    expect(send).not.toHaveBeenCalled();
  });

  test.each<[string, Visitor]>([
    ["Do Not Track", { navigator: { doNotTrack: "1" } }],
    ["Global Privacy Control", { navigator: { globalPrivacyControl: true } }],
    ["declined cookies", { consent: "denied" }],
    ["automated browsers", { navigator: { webdriver: true } }],
    ["crawlers", { navigator: { userAgent: GOOGLEBOT } }],
    ["localhost", { hostname: "localhost" }],
    ["previews", { hostname: "kubo-git-branch.vercel.app" }],
    ["staging", { hostname: "stg.kubojs.dev" }],
  ])("does not count: %s", (_name, visitor) => {
    visit(visitor)();
    expect(send).not.toHaveBeenCalled();
  });

  test("touches neither cookies nor browser storage", () => {
    visit({ consent: "granted" })();
    expect(send).toHaveBeenCalledTimes(1);
    expect(forbidden).not.toHaveBeenCalled();
  });

  test("fails silently when the request is blocked", async () => {
    send.mockImplementationOnce(() => Promise.reject(new TypeError("blocked")));
    visit()();
    await Bun.sleep(0);
    expect(send).toHaveBeenCalledTimes(1);
  });
});
