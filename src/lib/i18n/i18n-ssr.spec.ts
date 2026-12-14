import { render } from "svelte/server";
import { expect, it } from "vitest";
import { createI18n } from "./i18n.svelte.js";
import Harness from "./I18nHarness.spec.svelte";

const make = (serverLocale?: () => string | null | undefined) =>
  createI18n({
    dictionaries: { pt: { greeting: "Olá, {name}" }, en: { greeting: "Hello, {name}" } },
    tags: { pt: "pt-BR", en: "en-US" },
    fallback: "pt",
    serverLocale: serverLocale as () => "pt" | "en" | null | undefined,
  });

it("renders each request in the locale `serverLocale` answers for it", () => {
  let current: "pt" | "en" = "en";
  const i18n = make(() => current);

  expect(render(Harness, { props: { i18n } }).body).toContain("Hello, Ada");
  expect(i18n.tag).toBe("en-US");

  current = "pt";
  expect(render(Harness, { props: { i18n } }).body).toContain("Olá, Ada");
});

it("renders the fallback without `serverLocale`, or when it answers nothing on offer", () => {
  expect(make().t("greeting", { name: "Ada" })).toBe("Olá, Ada");
  expect(make(() => "fr").t("greeting", { name: "Ada" })).toBe("Olá, Ada");
  expect(make(() => null).locale).toBe("pt");
});

it("refuses to switch on the server, so one request cannot change the next one's language", () => {
  const i18n = make(() => "en");

  i18n.setLocale("pt");

  expect(i18n.locale).toBe("en");
});
