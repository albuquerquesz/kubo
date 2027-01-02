import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";

import {
  CONSENT_STORAGE_KEY,
  hasAnalyticsConsent,
  openConsentPreferences,
  readConsent,
  shouldAskConsent,
  subscribeConsent,
  writeConsent,
} from "../src/lib/consent";

class MemoryStorage {
  private data = new Map<string, string>();
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
}

describe("analytics consent", () => {
  beforeEach(() => {
    const target = new EventTarget();
    Object.assign(globalThis, {
      window: {
        localStorage: new MemoryStorage(),
        addEventListener: target.addEventListener.bind(target),
        removeEventListener: target.removeEventListener.bind(target),
        dispatchEvent: target.dispatchEvent.bind(target),
      },
    });
  });

  afterEach(() => {
    Reflect.deleteProperty(globalThis, "window");
  });

  test("starts unanswered and without consent", () => {
    expect(readConsent()).toBeNull();
    expect(hasAnalyticsConsent()).toBe(false);
  });

  test("stores the answer and notifies subscribers", () => {
    const listener = mock(() => {});
    const unsubscribe = subscribeConsent(listener);

    writeConsent("granted");
    expect(readConsent()).toBe("granted");
    expect(hasAnalyticsConsent()).toBe(true);

    writeConsent("denied");
    expect(hasAnalyticsConsent()).toBe(false);

    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    writeConsent("granted");
    expect(listener).toHaveBeenCalledTimes(2);
  });

  test("reopening the card keeps the answer until a new one is given", () => {
    expect(shouldAskConsent()).toBe(true);
    writeConsent("denied");
    expect(shouldAskConsent()).toBe(false);

    openConsentPreferences();
    expect(shouldAskConsent()).toBe(true);
    expect(readConsent()).toBe("denied");

    writeConsent("denied");
    expect(shouldAskConsent()).toBe(false);
  });

  test("keeps the answer in memory when storage is blocked", () => {
    const { localStorage } = window;
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() {
        throw new DOMException("blocked", "SecurityError");
      },
    });
    writeConsent("denied");
    expect(readConsent()).toBe("denied");
    expect(shouldAskConsent()).toBe(false);

    Object.defineProperty(window, "localStorage", { configurable: true, value: localStorage });
    writeConsent("granted");
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toBe("granted");
  });

  test("a refusal that cannot be saved wins over an older acceptance", () => {
    writeConsent("granted");
    const { setItem } = window.localStorage;
    window.localStorage.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
    writeConsent("denied");
    expect(hasAnalyticsConsent()).toBe(false);

    window.localStorage.setItem = setItem;
    writeConsent("denied");
  });

  test("ignores unknown stored values", () => {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, "maybe");
    expect(readConsent()).toBeNull();
  });

  test("is off outside the browser", () => {
    Reflect.deleteProperty(globalThis, "window");
    expect(readConsent()).toBeNull();
    expect(() => writeConsent("granted")).not.toThrow();
  });
});
