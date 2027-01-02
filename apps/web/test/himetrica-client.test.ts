import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";

import type { HimetricaClient } from "@himetrica/tracker-js";

import { createHimetricaClientGetter } from "../src/lib/himetrica";

const destroy = mock(() => {});
const fakeClient = { destroy } as Partial<HimetricaClient> as HimetricaClient;

describe("Himetrica client getter", () => {
  beforeEach(() => {
    Object.assign(globalThis, { window: globalThis });
  });

  afterEach(() => {
    Reflect.deleteProperty(globalThis, "window");
  });

  test("returns null without an API key", () => {
    const create = mock(() => fakeClient);
    const getClient = createHimetricaClientGetter(undefined, create, () => true);

    expect(getClient()).toBeNull();
    expect(create).not.toHaveBeenCalled();
  });

  test("returns null outside the browser", () => {
    Reflect.deleteProperty(globalThis, "window");
    const create = mock(() => fakeClient);
    const getClient = createHimetricaClientGetter("hm_test", create, () => true);

    expect(getClient()).toBeNull();
    expect(create).not.toHaveBeenCalled();
  });

  test("creates one client per page and reuses it", () => {
    const create = mock(() => fakeClient);
    const getClient = createHimetricaClientGetter("hm_test", create, () => true);

    expect(getClient()).toBe(fakeClient);
    expect(getClient()).toBe(fakeClient);
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith("hm_test");
  });

  test("returns null until the visitor accepts analytics", () => {
    const create = mock(() => fakeClient);
    let consented = false;
    const getClient = createHimetricaClientGetter("hm_test", create, () => consented);

    expect(getClient()).toBeNull();
    expect(create).not.toHaveBeenCalled();

    consented = true;
    expect(getClient()).toBe(fakeClient);

    consented = false;
    expect(getClient()).toBeNull();
  });

  test("shuts the client down on refusal and starts a new one if accepted again", () => {
    destroy.mockClear();
    const create = mock(() => fakeClient);
    let consented = true;
    const getClient = createHimetricaClientGetter("hm_test", create, () => consented);
    getClient();

    consented = false;
    getClient();
    getClient();
    expect(destroy).toHaveBeenCalledTimes(1);

    consented = true;
    expect(getClient()).toBe(fakeClient);
    expect(create).toHaveBeenCalledTimes(2);
  });
});
