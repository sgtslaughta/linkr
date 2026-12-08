# Linkr

Linkr is a bookmark manager that runs entirely in your browser. It is a static React site: there is no backend, and the app makes no third-party requests. Your links live in one `linkr.yaml` file that you keep wherever you like (browser storage, a file, a URL, GitHub, GitLab or S3), browse as nested groups, and edit visually or as YAML.

## Features

- Nested groups, with drag and drop, and an option to open a whole group in browser tabs.
- A YAML editor beside the visual editor, with validation.
- Per-link notes, tags, and metadata such as title and favicon, filled in from the page where it can be reached.
- Go-links: give a link a shortname, add Linkr as a site search in your browser, then type `lr <shortname>` in the address bar.
- A "Save to Linkr" bookmarklet that captures the page you are on.
- Import and export of browser bookmarks (Netscape HTML) and export of the library as JSON.
- Storage sources: browser storage, a local file, a URL (read-only), a GitHub repo file or Gist, a GitLab repo file or snippet, and S3 or S3-compatible storage.
- Optional encryption of the library with a passphrase (PBKDF2-SHA256, AES-GCM-256).
- Themes, plus an Appearance panel for density, fonts, backgrounds and custom CSS.
- Built-in Help with topics and walkthroughs (`#/help`).
- Works offline once loaded (installable PWA).

Help images and animations ship in `public/help/` (for example `public/help/getting-started.gif`).

## Quick start

1. Open your Linkr site (or run it locally, see Development). `?demo=1` loads a sample library.
2. Pick where your library lives in the Welcome dialog, or start with browser storage and change it later from Sources in the top bar or Settings ▸ Storage.
3. Add links, group them, and press Help for the walkthroughs.

### Deploying

Linkr builds to static files in `dist/`; any static host works.

- **GitHub Pages**: `.github/workflows/ci.yml` runs on every push and pull request: `npm ci`, `npm run check`, `npm run e2e`, `npm run build` (with `LINKR_SITE_URL` set to your Pages URL) and `npm run check:offline:dist`. On a push to `main` it then uploads `dist/` and deploys it with `actions/deploy-pages`. Enable Pages with the "GitHub Actions" source in the repository settings.
- **GitLab Pages**: `.gitlab-ci.yml` has the stages check, e2e, build, offline and deploy, running the same scripts (`LINKR_SITE_URL` comes from `$CI_PAGES_URL`). On `main`, the `pages` job copies `dist/` to `public/`.

## Development

Requires Node 22.

- `npm run dev` start the dev server
- `npm run build` typecheck and build to `dist/`
- `npm test` run unit tests (not the end-to-end flows)
- `npm run test:perf` run the tests including the performance ones
- `npm run e2e` run the end-to-end flows in `src/e2e`
- `npm run lint` lint
- `npm run typecheck` typecheck
- `npm run check` offline check, typecheck, lint and unit tests (CI also runs `npm run e2e`)
- `npm run check:offline` airgap guard: no CDN or external host names in the runtime source
- `npm run check:offline:dist` the same guard on the built `dist/`: nothing loads a resource from another origin (run after `npm run build`)
- `npm run check:focus-motion`, `npm run check:control-states`, `npm run check:overscroll` UI checks, run with a built app
- `npm run check:tile-footer -- <url>` every card's footer and actions sit whole inside the card and its visible parts never overlap (all themes, light and dark, every density, 1440 and 390, grid off and on, grid rows on the grid at default tokens; Shape extremes (dark), Preview card style, touch, windowed (1440)), run with a built app
- `npm run help:media` regenerate the help images and animations

## Self-hosting

Give Linkr its own origin; on a shared github.io account keep other Pages sites free of third-party scripts.

Set `LINKR_SITE_URL` at build time so the go-link search engine points at your copy.

### Content Security Policy

The build ships a strict CSP as a `<meta>` tag (see `src/app/csp.ts`; the dev server has none, since HMR needs inline scripts). A meta tag cannot set `frame-ancestors`, so if your host lets you send headers, add one to stop other sites framing Linkr:

```
Content-Security-Policy: frame-ancestors 'none'
```

`img-src` and `connect-src` allow `http:` so favicons, backgrounds and page-title lookups work on intranet hosts; storage still requires https (except localhost).

Browser floor: Firefox 110+, Chrome 105+, Safari 16.4+. The app shell uses CSS container queries (Firefox 110, Chrome 105, Safari 16) and the CSP needs `document.adoptedStyleSheets` (Chrome 73+, Firefox 101+, Safari 16.4+). The Appearance and Help panels open over the app at every width; the app behind them never shrinks or reflows.

## Security notes

- Tokens and S3 credentials stay in your browser (IndexedDB). They are sent only to the service they belong to. With encryption on, a token is stored encrypted with your passphrase.
- Remote storage requires https; `http://localhost` and `http://127.0.0.1` are exempt.
- Link URLs may use `http`, `https`, `ftp`, `mailto` or `file`. Anything else, such as `javascript:`, is refused and never opens. The one `javascript:` URL Linkr creates is the "Save to Linkr" bookmarklet itself.
- A lost passphrase cannot be recovered; Linkr says so wherever you set or enter one. "Remember on this device" stores the passphrase unencrypted in the browser, and the dialog warns about it.
- Notes render as safe markdown (React elements, never `innerHTML`).
