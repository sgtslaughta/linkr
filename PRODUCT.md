# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Vite, React 19, TypeScript, Tailwind v4, Radix primitives, CodeMirror 6 (YAML), dnd-kit, `yaml`, MiniSearch, vite-plugin-pwa. Static build hosted on GitHub Pages (`sgtslaughta.github.io/linkr`), works on any static host.

## Users

Individuals with many bookmarks spread across browsers and devices. Power users who want order, speed and ownership: they reach for links dozens of times a day and curate collections over years.

## Product Purpose

A real home for bookmarks: one portable, human-readable YAML file the user owns, reachable from any device. Success is that the user stops using browser bookmarks: every link is organized, findable in seconds, and the same everywhere.

## Positioning

One public static site; every visitor brings their own config from their own storage (GitHub Gist/repo, GitLab, local file, URL, browser storage). No server, no account, works offline. The data stays a plain YAML file the user can read, diff and edit by hand.

## Operating Context

Used as a daily launchpad / new-tab page and as a management tool. Reached by keyboard (⌘K palette, go-links typed in the address bar: `lr gh`), by bookmarklet capture from any page, and by drag and drop while reorganizing. Desktop-first; phones for lookup and capture.

## Capabilities and Constraints

- Unlimited nested groups; drag and drop; open a group and all descendants in tabs.
- Rich link metadata (title, url, shortname, description, markdown notes, tags, type, icon, color, pinned, archived, preview, source, timestamps). No visit counts.
- Hierarchical tags, built-in and user-defined link types, smart collections (saved queries), auto-group by domain or type on a chosen scope.
- Visual editor and YAML editor live side by side.
- Import/export Netscape bookmark HTML, YAML, JSON; duplicate detection.
- Pluggable storage, optimistic-concurrency sync with merge, opt-in client-side encryption.
- Icons work offline: bundled brand icons and glyphs, cached favicons, letter avatars.
- Extreme customization: backgrounds, surface transparency and blur, colors, type, shape, layout, per-group overrides, presets, custom CSS.
- Client-only. Full support Chromium and Firefox; Safari/iOS with fallbacks. Target ~10k links.
- Four built-in themes (Catalog Number default, Index Grid, Construction Grid, Terminal Yellow), each light and dark, everything overridable.

## Brand Commitments

Name: Linkr.

## Evidence on Hand

No users, testimonials, metrics or real screenshots yet. Demonstration bookmark data must be labeled sample.

## Product Principles

- Your data stays yours and readable.
- Organized, never cluttered: the screen stays calm as the collection grows.
- Any link within a keystroke or two.
- Customizable to the core, serious as a tool (never toy-like).

## Accessibility & Inclusion

Full keyboard operation, including accessible drag and drop alternatives ("Move to…"). WCAG AA contrast must hold across user themes where the app controls the defaults.
