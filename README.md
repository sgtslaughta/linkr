# Linkr

Linkr is a client-only bookmark manager: a static React site that loads a `linkr.yaml` file (from the browser, a file, a URL, GitHub or GitLab), lets you browse nested groups, edit visually or as YAML, and saves back. No backend.

## Development

- `npm run dev` start the dev server
- `npm run build` typecheck and build to `dist/`
- `npm test` run unit tests (not the end-to-end flows)
- `npm run e2e` run the end-to-end flows in `src/e2e`
- `npm run lint` lint
- `npm run typecheck` typecheck
- `npm run check` offline check, typecheck, lint and unit tests (CI also runs `npm run e2e`)

## Self-hosting

Give Linkr its own origin; on a shared github.io account keep other Pages sites free of third-party scripts.

Self-hosting: set `LINKR_SITE_URL` at build time so the go-link search engine points at your copy.

### Content Security Policy

The build ships a strict CSP as a `<meta>` tag (see `src/app/csp.ts`; the dev server has none, since HMR needs inline scripts). A meta tag cannot set `frame-ancestors`, so if your host lets you send headers, add one to stop other sites framing Linkr:

```
Content-Security-Policy: frame-ancestors 'none'
```

`img-src` and `connect-src` allow `http:` so favicons, backgrounds and page-title lookups work on intranet hosts; storage still requires https (except localhost).

Browser floor for the CSP: `document.adoptedStyleSheets` (Chrome 73+, Firefox 101+, Safari 16.4+). Older browsers run Linkr, but the YAML editor shows unstyled and custom CSS says it needs a newer browser.
