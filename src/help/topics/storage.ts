import type { HelpTopic } from '../types'

export const STORAGE: HelpTopic[] = [
  {
    id: 'storage-overview',
    title: 'Where your links are stored',
    keywords: ['storage', 'source', 'sources', 'sync', 'save', 'devices', 'switch'],
    related: ['storage-device', 'storage-file', 'storage-url', 'storage-github', 'storage-gitlab', 'storage-s3', 'encryption'],
    body: `Linkr has no server and no account. Your links are one file, \`linkr.yaml\`, stored in a source you choose.

## Sources

- [This device](#/help/storage-device): browser storage. No setup, no sync.
- [Local file](#/help/storage-file): a file on your computer.
- [URL](#/help/storage-url): any web address. Read-only.
- [GitHub](#/help/storage-github): a secret Gist or a file in a repository. Syncs across devices.
- [GitLab](#/help/storage-gitlab): a private snippet or a file in a project, on gitlab.com or your own instance. Syncs across devices.
- [S3](#/help/storage-s3): an object in an S3-compatible bucket (AWS, MinIO, Ceph). Syncs across devices.

## Working with sources

![The Sources dialog: saved sources with the active one marked, and Add a source](help/sources.png "Sources, in the top bar")

- Save several sources and switch between them in Sources. One is active at a time.
- Save library here (on a saved source's Options, or the last step of Add a source) copies your collection to that source and switches to it.
- On startup Linkr shows the copy cached on this device at once, then fetches the latest from the source.
- If that cached copy can't be read, it is set aside rather than overwritten. Sources → Set-aside copies lists them with Restore (one undo step), Download (plain YAML; locked copies ask for the passphrase) and Delete.

## What stays on this device

Never written to your file: your list of sources, the active source, access tokens, a device-only theme, local background images and the cached copy.`,
  },
  {
    id: 'storage-device',
    title: 'This device (browser storage)',
    keywords: ['device', 'browser', 'indexeddb', 'local', 'start fresh', 'storage'],
    related: ['storage-overview', 'import-export'],
    body: `Browser storage (Welcome → Local) keeps your file in this browser's storage. It needs no setup and works offline, but it does not sync.

![Add a source, first step: Browser storage chosen, with Local file beside it](help/storage-device.png "Welcome, then Local: Browser storage")

- Only this browser, on this device, can see it. Other browsers and private windows can't.
- Clearing site data for Linkr deletes it.
- Export a YAML backup now and then. See [Import and export](#/help/import-export).

## Keep the demo, or move your library

1. Choose Keep in this browser. The demo becomes your library.
2. To move it, choose Sources, then Add a source.
3. Pick the storage, such as S3, and fill in its details.
4. Choose Continue through Check and Sync.
5. Choose Save library here. Your links now live there.

![The demo banner's Keep in this browser saves the demo here; Sources, Add a source, S3 with example details, Continue through Check and Sync, and Save library here moves the links to S3](help/save-to.gif "Keep the demo, then move it to synced storage")

On smaller screens, Sources… is in the More (⋯) menu.`,
  },
  {
    id: 'storage-file',
    title: 'Local file',
    keywords: ['file', 'local', 'disk', 'open', 'download', 'upload', 'yaml'],
    related: ['storage-overview', 'yaml-editor'],
    body: `Open a \`linkr.yaml\` file from your computer. You can keep it in a folder that another tool syncs, such as a cloud drive.

1. Choose Get started, then Open an existing linkr.yaml…
2. Pick the file. Linkr opens it and saves changes back to it.
3. After a reload, the top bar shows Allow saving. Choose it.
4. Allow it in the browser prompt. The top bar shows Saved.

![Get started, then Open an existing linkr.yaml… opens a Team library from the file; after a reload the top bar shows Allow saving, and choosing it brings back Saved](help/storage-file.gif "Open a linkr.yaml from your computer")

- In Chrome, Edge and Brave, Linkr saves back to the same file. After a reload it remembers the file; select Allow saving once to let it write again, or choose "Allow on every visit" when the browser asks.
- A file on a shared drive (a mapped network drive or a \\\\server\\share path) works too. You need write access to its folder, not just the file. If someone else changes it, Linkr reloads it, or merges it with your unsaved edits.
- In Firefox and Safari, browsers can't write to files, so the source is labelled Download on save. Saving downloads an updated copy. Replace the old file with it.`,
  },
  {
    id: 'storage-url',
    title: 'URL (read-only)',
    keywords: ['url', 'link', 'web', 'read only', 'share', 'raw'],
    related: ['storage-overview', 'custom-css', 'troubleshooting'],
    body: `Open a \`linkr.yaml\` from any https address, such as a raw file on GitHub or your own website. Use it to share a collection with others.

![Add a source, Connect step for a URL: the address field for the linkr.yaml](help/storage-url.png "Welcome, then Remote: URL, read-only")

- It is read-only. To make changes, choose Sources, Add a source, and finish with Save library here on a source you can write to.
- The server must allow other sites to read the file (CORS). GitHub raw URLs and Gist raw URLs do.
- Custom CSS in the file is off until you allow it. See [Custom CSS](#/help/custom-css).`,
  },
  {
    id: 'storage-github',
    title: 'GitHub Gist or repository',
    keywords: ['github', 'gist', 'repo', 'repository', 'token', 'pat', 'access token', 'scope', 'permissions'],
    related: ['storage-overview', 'encryption', 'privacy-security', 'troubleshooting'],
    body: `Linkr can keep your file in a secret Gist (easiest) or in a file in a repository. Both need a personal access token. Linkr talks to GitHub directly from your browser.

## Create a token

Make a token just for Linkr and give it an expiry date.

For a Gist:

1. On GitHub, open [Fine-grained tokens](https://github.com/settings/personal-access-tokens/new).
2. Name it Linkr and choose an expiration.
3. Under Account permissions, set Gists to Read and write. Nothing else is needed.
4. Generate the token and copy it.

A classic token with only the \`gist\` scope also works.

For a repository file:

1. Open [Fine-grained tokens](https://github.com/settings/personal-access-tokens/new), name it and choose an expiration.
2. Under Repository access, choose Only select repositories and pick the one repository.
3. Under Repository permissions, set Contents to Read and write. Metadata: Read is added automatically.
4. Generate the token and copy it.

A classic token with \`repo\` (private repositories) or \`public_repo\` (public ones) also works, but it reaches every repository you own.

## Connect

1. Choose Get started in the top bar, then Remote.
2. Choose GitHub Gist, then Continue.
3. Keep Create a new secret Gist, and paste your token.
4. Choose Continue. Linkr checks the token.
5. Choose Save library here. The top bar shows Saved.

![The welcome screen's Remote choice, GitHub Gist and Continue; the Connect step with Create a new secret Gist and the token pasted in, hidden as dots; then Continue through the checks and Save library here, ending on Saved in the top bar](help/github-gist.gif "Connect a GitHub Gist")

Linkr checks the token with GitHub, then (after the sync settings step, where Continue keeps the defaults) creates a secret Gist with \`linkr.yaml\`, and saves your library there. In Sources, Add a source offers the same steps.

- Existing Gist: choose Use an existing Gist and enter its id (the last part of its URL).
- Repository: enter the owner, repository, branch and file path, such as \`linkr.yaml\`. The repository must already exist; it can be private. Linkr creates the file if it is missing.

Paste your token only into Linkr. Never share it in an issue, chat or email.

## Is it private?

Secret Gists are unlisted, not private: anyone who has the link can read them. To keep links private, turn on [encryption](#/help/encryption). Saving unencrypted to a public repository shows a warning first.

## Where the token goes

Tokens stay on this device. They are encrypted when encryption is on, and sent only to api.github.com.

## Revoke a token

Open [Fine-grained tokens](https://github.com/settings/personal-access-tokens) (or [classic tokens](https://github.com/settings/tokens)) and delete it. Then remove the source from Linkr on each device.`,
  },
  {
    id: 'storage-gitlab',
    title: 'GitLab snippet or repository',
    keywords: ['gitlab', 'snippet', 'project', 'repository', 'token', 'access token', 'scope', 'self-managed', 'self-hosted'],
    related: ['storage-overview', 'encryption', 'privacy-security', 'troubleshooting'],
    body: `Linkr can keep your file in a private snippet or in a file in a project, on gitlab.com or a self-managed GitLab. Linkr talks to GitLab directly from your browser.

## Create a token

1. In GitLab, open your avatar, then Edit profile, then Access tokens (\`/-/user_settings/personal_access_tokens\`).
2. Name it Linkr and set an expiry date.
3. Tick the \`api\` scope. It is needed to write snippets and repository files. If you only read, \`read_api\` is enough.
4. Create the token and copy it.

For a project file you can use a project access token instead (the project's Settings, then Access tokens) with the \`api\` scope and a role that can push to the branch. Snippets need a personal access token.

## Connect

![Add a source, Connect step for a GitLab repo file: GitLab address, project ID or path, file path, branch and token](help/storage-gitlab.png "Connect: GitLab")

- GitLab address: leave it as \`https://gitlab.com\`, or enter your own, such as \`https://gitlab.example.com\`. The address must start with https.
- Snippet: Linkr creates a private snippet with \`linkr.yaml\`, or enter the number from an existing snippet's URL.
- Project file: enter the Project ID or path, the branch and the file path. The project ID is the number on the project's overview page, under its name (or in the ⋮ menu, Copy project ID); the path works too, like \`group/project\`. The project must already exist.

Paste your token only into Linkr. Never share it in an issue, chat or email.

## Where the token goes

Tokens stay on this device. They are encrypted when encryption is on, and sent only to the GitLab instance you entered.

## Revoke a token

Open Access tokens in GitLab and select Revoke next to it. Then remove the source from Linkr on each device.`,
  },
  {
    id: 'storage-s3',
    title: 'S3 or S3-compatible storage',
    keywords: ['s3', 'minio', 'ceph', 'aws', 'bucket', 'object', 'access key', 'cors', 'etag', 'self-hosted', 'airgapped'],
    related: ['storage-overview', 'encryption', 'privacy-security', 'troubleshooting'],
    body: `Linkr can keep your file as one object in a bucket on AWS S3, MinIO, Ceph RGW or any S3-compatible store. Linkr signs each request in your browser (AWS Signature V4) and talks to the endpoint directly.

## Connect

1. Choose Get started, then Remote.
2. Choose S3, then Continue.
3. Fill in the endpoint, the bucket and the access keys.
4. Choose Continue. Linkr checks that it can read and write.
5. Choose Continue, keep the sync settings, and choose Continue again.
6. Choose Save library here. The top bar shows Saved.

![Get started, Remote, S3; the Connect step filled in with an example endpoint, bucket and keys; the Check step passes, Sync keeps autosave on, and Save library here opens the library with Saved in the top bar](help/storage-s3.gif "Connect S3 storage")

The fields:

- Endpoint: the store's address, such as \`https://minio.example.com\` or \`https://s3.eu-west-1.amazonaws.com\`. It must use https; plain http is allowed only for localhost.
- Bucket and object key: the key defaults to \`linkr.yaml\`. It is created on first save.
- Region: \`us-east-1\` unless your store says otherwise.
- Path-style URLs: on for MinIO and Ceph (\`host/bucket/key\`); off for AWS virtual-hosted buckets (\`bucket.host/key\`).
- Access key ID and secret access key: use a key made just for Linkr.

Linkr reads the object once to test the connection before it saves the source.

## CORS

The browser only lets Linkr talk to the bucket if the bucket's CORS rules allow this site's origin. Allow GET, PUT and HEAD, allow the request headers, and expose the ETag header (Linkr uses it to detect changes from other devices). Replace the origin with the address you open Linkr at:

\`\`\`json
[
  {
    "AllowedOrigins": ["https://linkr.example.com"],
    "AllowedMethods": ["GET", "PUT", "HEAD"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
\`\`\`

For the AWS CLI, wrap the list as \`{"CORSRules": [...]}\` and run \`aws s3api put-bucket-cors --bucket links --cors-configuration file://cors.json\`. MinIO and Ceph accept the same rules through their S3 API.

## Least-privilege policy

Give the key access to the one object only:

\`\`\`json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:GetObject", "s3:PutObject"],
      "Resource": "arn:aws:s3:::links/linkr.yaml"
    }
  ]
}
\`\`\`

## Sync

Each save sends the ETag Linkr last saw (If-Match), so a change from another device is merged, never overwritten. Conditional writes need a recent store (AWS since late 2024, current MinIO and Ceph). On older stores Linkr still checks the ETag with a HEAD request just before each save, which catches a stale device but not two saves in the same moment. See [Sync and conflicts](#/help/sync-and-conflicts).

## Where the keys go

Both keys stay on this device. They are encrypted when encryption is on. The secret is never sent: it only signs requests to the endpoint you entered. To revoke access, delete the key in your store, then remove the source from Linkr on each device.`,
  },
  {
    id: 'encryption',
    title: 'Encryption',
    keywords: ['encryption', 'encrypt', 'passphrase', 'password', 'private', 'lock', 'secure'],
    related: ['privacy-security', 'storage-github', 'storage-gitlab', 'storage-s3'],
    body: `Turn on encryption to make your file unreadable to anyone without your passphrase, including whoever hosts it.

## Turn it on

1. Choose Sources in the top bar.
2. Choose Options on the source in use, then Encrypt…
3. Type a passphrase twice. Keep it in a password manager.
4. Choose Encrypt and save. A lock marks the source.

![Sources, then Options on This browser and Encrypt…; the passphrase is typed twice, hidden as dots, and Encrypt and save marks the source with a lock](help/encryption.gif "Turn on encryption")

On smaller screens, Sources… is in the More (⋯) menu. A new remote source can be encrypted from the start: turn on Encrypt this source in its Connect step.

## How it works

- Your file is encrypted in the browser before it is saved, with AES-256-GCM and a key derived from your passphrase (PBKDF2-SHA256, 600,000 iterations).
- Access tokens saved on this device are encrypted with the same passphrase.
- Linkr asks for the passphrase once per session. You can choose to remember it on this device.

![The passphrase prompt for an encrypted library, with the option to remember it on this device](help/passphrase.png "Unlocking an encrypted library")

## Keep your passphrase safe

Your passphrase cannot be recovered. Linkr never sees or stores it anywhere else, so if you lose it, the encrypted file can't be opened by anyone. Store it in a password manager.

The saved file is a small envelope starting with \`linkr-encrypted: 1\`. It can't be edited by hand.`,
  },
  {
    id: 'sync-and-conflicts',
    title: 'Sync and conflicts',
    keywords: ['sync', 'conflict', 'merge', 'autosave', 'save', 'status', 'devices', 'version'],
    related: ['storage-overview', 'offline', 'troubleshooting'],
    body: `With autosave on, Linkr saves 2 seconds after your last change. The status chip shows saved, syncing, offline or conflict. Turn autosave off with \`settings.autosave: false\` and save yourself.

## When two devices change the file

Before saving, Linkr checks whether the file changed since you loaded it. If it did, Linkr merges the two versions item by item:

- Changes to different links or groups merge on their own.
- A move and an edit to the same item both apply.
- The same field changed on both devices, or an item edited on one and deleted on the other, is a conflict.

For conflicts, the Resolve sync conflicts dialog opens, and the top bar shows Conflict until you choose (choose it to open the dialog again):

1. Edit and save a link that another device changed too.
2. In the dialog, pick the version to keep for each item.
3. Choose Apply choices. Linkr saves them.

![A link is renamed here while another device renamed it too; Resolve sync conflicts shows This device and the source side by side, the other version is picked, and Apply choices saves it](help/conflict.gif "Resolve a sync conflict")

Apply choices keeps the version picked for each item (This device unless you pick the other) and saves. Keep all from this device and Take all from the source's name decide every item at once. Nothing changes until you choose one of the three.

A group deleted on one device while a link was added to it on another is kept, so nothing is lost.`,
  },
  {
    id: 'offline',
    title: 'Working offline',
    keywords: ['offline', 'network', 'install', 'app', 'pwa', 'cache'],
    related: ['sync-and-conflicts', 'go-links'],
    body: `After the first visit, Linkr works without a network connection. You can install it as an app from your browser's menu.

- Your collection loads from the copy cached on this device.
- Offline, bundled brand logos and letter icons still show; most sites' own favicons don't.
- You can keep editing. The status chip shows offline, and Linkr saves when you're back online (for storage it can write to by itself). Keep the tab open until it shows saved.
- Help works offline too.

![The status chip in the top bar showing offline, with the library still open](help/offline.png "Offline: the status chip")`,
  },
]
