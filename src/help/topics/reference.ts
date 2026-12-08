import { schemaMarkdown } from '../schema'
import type { HelpTopic } from '../types'

const EXAMPLE = `\`\`\`
version: 2
settings:
  openTabsConfirmAbove: 3
  iconService: direct
  tags:
    dev/rust: { color: "#f74c00" }
  smart:
    - { id: s1, name: Rust, query: "tag:dev/rust" }
groups:
  - name: Dev
    icon: lucide:code
    links:
      - url: https://doc.rust-lang.org/std/
        title: Rust docs
        short: rs
        tags: [dev/rust]
        icon: simple:rust
    groups:
      - name: Tools
        links:
          - url: https://github.com
            short: gh
\`\`\``

export const REFERENCE: HelpTopic[] = [
  {
    id: 'yaml-schema',
    title: 'YAML schema reference',
    keywords: ['yaml', 'schema', 'format', 'fields', 'keys', 'reference', 'file', 'linkr.yaml'],
    related: ['yaml-editor', 'import-export', 'keyboard-shortcuts'],
    body: `Your whole collection is one file, \`linkr.yaml\`. You can write it by hand. Only \`url\` on each link is required; everything else has a sensible default.

## Rules

- Ids are optional. Linkr assigns a short random id to any link or group without one when the file loads, and keeps it from then on.
- Keys Linkr doesn't know are kept on every save, so other tools can add their own.
- Comments are kept on a best-effort basis. Edits in the visual editor may drop them.
- Shortnames must be unique across the whole file.
- Tags are hierarchical by \`/\`: \`dev/rust\` is found by \`tag:dev\`.
- Icons can be an emoji (\`🦀\`), a Lucide glyph (\`lucide:code\`), a brand icon (\`simple:rust\`), an http or https image URL on the link's own site, or a \`data:image/…\` URI. SVG data URIs are removed for safety. An image URL on another site, or on a group or type, stays in the file but is not shown.
- Links whose URL isn't http, https, ftp, mailto or file are removed on load.
- A file with a newer \`version\` than this app knows opens read-only.

## Minimal example

${EXAMPLE}

## Fields

Paths use \`[]\` for list items. \`groups[].links[].short\` is the \`short\` key of a link inside a group.

${schemaMarkdown()}`,
  },
  {
    id: 'privacy-security',
    title: 'Privacy and security',
    keywords: ['privacy', 'security', 'data', 'tracking', 'safe', 'leak', 'third party'],
    related: ['encryption', 'storage-github', 'storage-gitlab', 'custom-css'],
    body: `Linkr runs entirely in your browser. There is no Linkr server and no account, and the site loads no third-party scripts or trackers.

## Your data

- Your file goes only to the source you chose.
- Access tokens stay on this device, encrypted when encryption is on, and are sent only to their own API (GitHub or your GitLab instance).
- Secret Gists are unlisted, not private. Anyone with the link can read an unencrypted one. Use [encryption](#/help/encryption) to keep links private.
- Linkr stores no visit counts or history.

## Requests Linkr makes

- To your source, to load and save the file.
- For icons: each link's own site, for its favicon (\`settings.iconService: direct\`, the default). A third-party icon service (\`duckduckgo\` or \`google\`) is used only if you choose it. Set it to \`none\` for no icon requests. An icon URL stored on a link is loaded only from that link's own site.

## Built-in protections

- Links whose URL isn't http, https, ftp, mailto or file are removed on load.
- Notes are shown as markdown: paragraphs, line breaks, bold, italic, \`code\`, bullet and numbered lists, and links (\`[text](https://…)\` or a bare web address; web, mail and file links only). Anything else, HTML included, is displayed as text.
- Custom CSS from a URL source or an imported preset is off until you allow it.`,
  },
  {
    id: 'troubleshooting',
    title: 'Troubleshooting',
    keywords: ['problem', 'error', 'help', 'fix', 'not working', 'blocked', 'failed', '401', '403', '404'],
    related: ['storage-github', 'storage-gitlab', 'sync-and-conflicts', 'encryption'],
    summary: 'What to do when tabs are blocked, a token or passphrase is rejected, a file is not found or opens read-only.',
    body: `## Only one tab opened

Your browser blocked pop-ups. Allow pop-ups for this site in the address bar (Chrome, Edge, Firefox) or in Settings, Websites, Pop-up Windows (Safari), then try again.

![Linkr's message after a blocked pop-up: how many tabs opened, and how to allow pop-ups](help/popup-guide.png "When the browser blocks tabs")

## Token rejected

The source answered 401 or 403: the token is wrong, expired, revoked, or lacks permission. Create a new token with the permissions in [GitHub](#/help/storage-github) or [GitLab](#/help/storage-gitlab), then update it in Sources. On GitHub, a 403 can also be the rate limit; wait a few minutes.

## Not found

The source answered 404: the Gist, snippet, repository, project, branch or file path doesn't exist, or the token can't see it. Check each field in Sources. A fine-grained GitHub token only sees the repositories you picked.

## Offline

Linkr can't reach the source. You can keep working; it saves when the connection is back. If you're online, check that the source URL is right. A URL source must allow cross-site reads (CORS).

## Conflict

Another device saved first and some changes touch the same item. In Resolve sync conflicts, pick a version per item and choose Apply, or choose Keep all from this device or Take all from the source. See [Sync and conflicts](#/help/sync-and-conflicts).

## The file opened read-only

The file has a newer \`version\` than this copy of Linkr knows. Reload the page to get the latest app. A URL source is always read-only; to copy it somewhere you can edit, choose Sources, Add a source, and finish with Save library here.

## Wrong passphrase

The passphrase doesn't match the one used to encrypt the file. Check caps lock and keyboard layout. Your passphrase cannot be recovered, so without it the file stays locked.

## Custom CSS isn't applied

Custom CSS is off for files opened from a URL until you allow it. See [Custom CSS](#/help/custom-css).

## GitLab host refused

The instance address must start with \`https://\`. Enter it as \`https://gitlab.example.com\`.`,
  },
]
