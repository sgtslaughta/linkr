# Linkr

Linkr is a client-only bookmark manager: a static React site that loads a `linkr.yaml` file (from the browser, a file, a URL, GitHub or GitLab), lets you browse nested groups, edit visually or as YAML, and saves back. No backend.

## Development

- `npm run dev` start the dev server
- `npm run build` typecheck and build to `dist/`
- `npm test` run tests
- `npm run lint` lint
- `npm run typecheck` typecheck
- `npm run check` typecheck, lint and test

## Self-hosting

Give Linkr its own origin; on a shared github.io account keep other Pages sites free of third-party scripts.

Self-hosting: set `LINKR_SITE_URL` at build time so the go-link search engine points at your copy.
