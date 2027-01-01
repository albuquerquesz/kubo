import { describe, expect, test } from "bun:test";

import { formatMessage } from "../src/i18n/format-message";
import {
  localeFromAcceptLanguage,
  localeFromSegments,
  resolveLocale,
} from "../src/i18n/resolve-locale";
import { siteMetadata } from "../src/i18n/site-metadata";

describe("localeFromAcceptLanguage", () => {
  test.each(["pt", "pt-BR", "pt-PT", "pt-br;q=0.9", "pt-PT;q=0.8,en;q=0.9"])(
    "maps %p to pt-BR",
    (header) => {
      expect(localeFromAcceptLanguage(header)).toBe("pt-BR");
    },
  );

  test.each(["en-US", "fr", "en-US,en;q=0.9", "fr-CH, fr;q=0.9, *;q=0.5", "ptx"])(
    "maps %p to en-US",
    (header) => {
      expect(localeFromAcceptLanguage(header)).toBe("en-US");
    },
  );

  test.each([null, undefined, "", " , ", "*", "*;q=0.5", "123"])(
    "finds no usable language in %p",
    (header) => {
      expect(localeFromAcceptLanguage(header)).toBeNull();
    },
  );
});

describe("resolveLocale", () => {
  test("a valid cookie wins over Accept-Language", () => {
    expect(resolveLocale({ cookie: "en-US", acceptLanguage: "pt-BR,pt;q=0.9" })).toBe("en-US");
    expect(resolveLocale({ cookie: "pt-BR", acceptLanguage: "en-US" })).toBe("pt-BR");
  });

  test("an invalid cookie falls back to Accept-Language", () => {
    expect(resolveLocale({ cookie: "fr-FR", acceptLanguage: "en" })).toBe("en-US");
  });

  test("without cookie and usable Accept-Language it stays in Portuguese", () => {
    expect(resolveLocale({})).toBe("pt-BR");
    expect(resolveLocale({ acceptLanguage: "*" })).toBe("pt-BR");
  });
});

describe("localeFromSegments", () => {
  test.each([
    ["(home)", "en"],
    ["(home)", "blog", "drizzle-ou-prisma", "en"],
  ])("English routes: %p", (...segments) => {
    expect(localeFromSegments(segments)).toBe("en-US");
  });

  test.each([
    ["(home)"],
    ["(home)", "new"],
    ["(home)", "blog"],
    ["(home)", "blog", "en"],
    ["(home)", "blog", "drizzle-ou-prisma"],
    ["docs"],
    ["docs", "cli/en"],
    ["/_not-found"],
  ])("everything else is Portuguese: %p", (...segments) => {
    expect(localeFromSegments(segments)).toBe("pt-BR");
  });
});

describe("site metadata", () => {
  test("describes each language with its own title and Open Graph locale", () => {
    expect(siteMetadata("pt-BR")).toMatchObject({
      title: "kubojs — crie projetos TypeScript type-safe",
      openGraph: { locale: "pt_BR" },
    });
    expect(siteMetadata("en-US")).toMatchObject({
      title: "kubojs — create type-safe TypeScript projects",
      openGraph: { locale: "en_US" },
    });
  });
});

test("formatMessage interpolates placeholders", () => {
  expect(formatMessage("Copy command: {command}", { command: "bun create kubojs@latest" })).toBe(
    "Copy command: bun create kubojs@latest",
  );
});
