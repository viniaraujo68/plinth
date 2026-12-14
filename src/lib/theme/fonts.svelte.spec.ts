import { expect, it } from "vitest";
import "./theme.css";

const fontRequests = () =>
  performance
    .getEntriesByType("resource")
    .map((entry) => new URL(entry.name))
    .filter((url) => url.pathname.endsWith(".woff2") || url.hostname.startsWith("fonts."));

it("loads both families from the package, never from a third party", async () => {
  const [sans] = await document.fonts.load('400 16px "Instrument Sans"', "Ação");
  const [mono] = await document.fonts.load('400 16px "JetBrains Mono"', "0O");

  expect(sans?.status).toBe("loaded");
  expect(mono?.status).toBe("loaded");
  expect(new Set(fontRequests().map((url) => url.origin))).toEqual(new Set([location.origin]));
});
