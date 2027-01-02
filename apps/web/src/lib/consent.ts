/** Visitor's answer to the cookie / analytics card. `null` means not answered yet. */
export type AnalyticsConsent = "granted" | "denied";

export const CONSENT_STORAGE_KEY = "kubo:analytics-consent";
const CONSENT_EVENT = "kubo:analytics-consent-change";

/** Answer that could not be saved (blocked or full storage). It lasts until the page is reloaded. */
let unsavedConsent: AnalyticsConsent | null = null;
let preferencesOpen = false;

/** Saved value; `null` too when storage is blocked (private mode, policies). */
function readStorage(): string | null {
  try {
    return window.localStorage.getItem(CONSENT_STORAGE_KEY);
  } catch {
    return null;
  }
}

function saveToStorage(consent: AnalyticsConsent): boolean {
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, consent);
    return true;
  } catch {
    return false;
  }
}

export function readConsent(): AnalyticsConsent | null {
  if (typeof window === "undefined") return null;
  const value = unsavedConsent ?? readStorage();
  return value === "granted" || value === "denied" ? value : null;
}

/** Saves the answer and closes the card. */
export function writeConsent(consent: AnalyticsConsent): void {
  if (typeof window === "undefined") return;
  unsavedConsent = saveToStorage(consent) ? null : consent;
  preferencesOpen = false;
  window.dispatchEvent(new Event(CONSENT_EVENT));
}

/** Shows the card again. The current answer stays valid until the visitor gives a new one. */
export function openConsentPreferences(): void {
  preferencesOpen = true;
  window.dispatchEvent(new Event(CONSENT_EVENT));
}

export function shouldAskConsent(): boolean {
  return preferencesOpen || readConsent() === null;
}

export function hasAnalyticsConsent(): boolean {
  return readConsent() === "granted";
}

/** Notifies on changes from this tab and from other tabs. */
export function subscribeConsent(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === CONSENT_STORAGE_KEY) listener();
  };
  window.addEventListener(CONSENT_EVENT, listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CONSENT_EVENT, listener);
    window.removeEventListener("storage", onStorage);
  };
}
