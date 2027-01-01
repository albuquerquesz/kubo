import { describe, expect, test } from "bun:test";

import { NextRequest } from "next/server";

import { config, proxy } from "../src/proxy";

function visit(path: string, headers: Record<string, string> = {}) {
  const response = proxy(new NextRequest(`https://kubojs.dev${path}`, { headers }));
  return {
    rewrite: response.headers.get("x-middleware-rewrite"),
    location: response.headers.get("location"),
    cookie: response.cookies.get("kubo-locale")?.value,
  };
}

const ENGLISH_HOME = "https://kubojs.dev/en";

describe("home language", () => {
  test("serves Portuguese to a Portuguese browser and remembers it", () => {
    expect(visit("/", { "accept-language": "pt-BR,pt;q=0.9" })).toMatchObject({
      rewrite: null,
      cookie: "pt-BR",
    });
  });

  test.each(["en-US,en;q=0.9", "fr"])("serves English to %p and remembers it", (language) => {
    expect(visit("/", { "accept-language": language })).toMatchObject({
      rewrite: ENGLISH_HOME,
      cookie: "en-US",
    });
  });

  test("a crawler without language gets Portuguese and no cookie", () => {
    expect(visit("/")).toMatchObject({ rewrite: null, cookie: undefined });
  });

  test("the cookie wins over the browser language and is not written again", () => {
    expect(visit("/", { "accept-language": "pt-BR", cookie: "kubo-locale=en-US" })).toMatchObject({
      rewrite: ENGLISH_HOME,
      cookie: undefined,
    });
    expect(visit("/", { "accept-language": "en-US", cookie: "kubo-locale=pt-BR" })).toMatchObject({
      rewrite: null,
      cookie: undefined,
    });
  });

  test("keeps the query string", () => {
    expect(visit("/?auth=true", { "accept-language": "en" })).toMatchObject({
      rewrite: `${ENGLISH_HOME}?auth=true`,
    });
  });
});

test("the internal English address redirects to the home", () => {
  expect(visit("/en?auth=true").location).toBe("https://kubojs.dev/?auth=true");
});

test("runs only on the home, so docs and blog stay static", () => {
  expect(config.matcher).toEqual(["/", "/en"]);
});
