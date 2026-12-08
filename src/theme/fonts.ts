import type { ThemeId } from "./types";

/**
 * Self-hosted fontsource CSS per theme, loaded on demand (one chunk per family weight).
 * Catalog Number's Manrope + JetBrains Mono are imported statically in main.tsx (JetBrains Mono also serves Index Grid).
 */
export const FONT_LOADERS: Record<ThemeId, () => Promise<unknown>[]> = {
  "catalog-number": () => [],
  "index-grid": () => [
    import("@fontsource/archivo/400.css"),
    import("@fontsource/archivo/500.css"),
    import("@fontsource/archivo/600.css"),
    import("@fontsource/archivo/700.css"),
    import("@fontsource/archivo-black/400.css"),
  ],
  "construction-grid": () => [
    import("@fontsource/rethink-sans/400.css"),
    import("@fontsource/rethink-sans/500.css"),
    import("@fontsource/rethink-sans/600.css"),
    import("@fontsource/rethink-sans/700.css"),
    import("@fontsource/rethink-sans/800.css"),
  ],
  "terminal-yellow": () => [
    import("@fontsource/hanken-grotesk/400.css"),
    import("@fontsource/hanken-grotesk/500.css"),
    import("@fontsource/hanken-grotesk/600.css"),
    import("@fontsource/hanken-grotesk/700.css"),
    import("@fontsource/hanken-grotesk/800.css"),
    import("@fontsource/hanken-grotesk/900.css"),
  ],
};

const loading = new Map<ThemeId, Promise<void>>();

/** Idempotent per id; a failed load (offline) is forgotten so the next call retries. Never rejects. */
export function loadThemeFonts(id: ThemeId): Promise<void> {
  let p = loading.get(id);
  if (!p) {
    p = Promise.all(FONT_LOADERS[id]()).then(
      () => undefined,
      () => void loading.delete(id),
    );
    loading.set(id, p);
  }
  return p;
}

/** Bundled families that another theme loads: picking one in a font token loads that theme's chunks. */
const FAMILY_THEME: [RegExp, ThemeId][] = [
  [/'Archivo( Black)?'/i, "index-grid"],
  [/'Rethink Sans'/i, "construction-grid"],
  [/'Hanken Grotesk'/i, "terminal-yellow"],
];

/** Theme ids whose font chunks a CSS font list needs (Manrope and JetBrains Mono are always loaded). */
export function familyThemes(fonts: string): ThemeId[] {
  return FAMILY_THEME.filter(([re]) => re.test(fonts)).map(([, id]) => id);
}
