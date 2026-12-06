/**
 * A bundled glyph id: `lucide:` (Lucide), `simple:`/`mono:` (Simple Icons in colour / text colour),
 * `logos:` (full-colour logos) or `fun:` (Fluent Emoji). Names are short slugs, never markup or URLs.
 */
export const GLYPH_ID = /^(lucide|simple|mono|logos|fun):[a-z0-9][a-z0-9_.-]{0,63}$/i

export const isGlyphId = (v: string): boolean => GLYPH_ID.test(v)
