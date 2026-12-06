import { beforeEach, describe, expect, it, vi } from "vitest";
import * as fonts from "./fonts";
import type { ThemeId } from "./types";

let { FONT_LOADERS, loadThemeFonts } = fonts;
const ids = Object.keys(FONT_LOADERS) as ThemeId[];

beforeEach(async () => {
  vi.resetModules(); // fresh once-per-id cache
  ({ FONT_LOADERS, loadThemeFonts } = await import("./fonts"));
});

describe("loadThemeFonts", () => {
  it("covers all four built-ins and resolves", async () => {
    expect([...ids].sort()).toEqual([
      "catalog-number",
      "construction-grid",
      "index-grid",
      "terminal-yellow",
    ]);
    for (const id of ids)
      await expect(loadThemeFonts(id)).resolves.toBeUndefined();
  });
  it("imports once per id", async () => {
    const spy = vi.fn(() => [Promise.resolve()]);
    const orig = FONT_LOADERS["index-grid"];
    FONT_LOADERS["index-grid"] = spy;
    try {
      await loadThemeFonts("index-grid");
      await loadThemeFonts("index-grid");
      expect(spy).toHaveBeenCalledTimes(1);
    } finally {
      FONT_LOADERS["index-grid"] = orig;
    }
  });
  it("retries after a failed load", async () => {
    const spy = vi
      .fn()
      .mockImplementationOnce(() => [Promise.reject(new Error("x"))])
      .mockReturnValue([Promise.resolve()]);
    const orig = FONT_LOADERS["terminal-yellow"];
    FONT_LOADERS["terminal-yellow"] = spy;
    try {
      await expect(loadThemeFonts("terminal-yellow")).resolves.toBeUndefined();
      await loadThemeFonts("terminal-yellow");
      expect(spy).toHaveBeenCalledTimes(2);
    } finally {
      FONT_LOADERS["terminal-yellow"] = orig;
    }
  });
});
