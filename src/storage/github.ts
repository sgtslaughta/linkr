import { StorageError, type StorageAdapter } from "./types";

const API = "https://api.github.com";
const FILE = "linkr.yaml";

function toB64(text: string): string {
  let bin = "";
  new TextEncoder()
    .encode(text)
    .forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
}

function fromB64(b64: string): string {
  const bin = atob(b64.replace(/\s/g, ""));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

async function gh(
  token: string,
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      ...init,
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
    });
  } catch {
    throw new StorageError("network", "Network error");
  }
  if (
    res.status === 429 ||
    (res.status === 403 &&
      (res.headers.get("x-ratelimit-remaining") === "0" ||
        res.headers.has("retry-after")))
  ) {
    throw new StorageError("network", "GitHub rate limit, try again later");
  }
  if (res.status === 401 || res.status === 403)
    throw new StorageError("auth", "Access denied");
  if (res.status === 404) throw new StorageError("not-found", "Not found");
  if (res.status === 409 || res.status === 422)
    throw new StorageError("conflict", "Remote changed");
  if (!res.ok) throw new StorageError("network", `HTTP ${res.status}`);
  return res;
}

async function json<T>(res: Response): Promise<T> {
  try {
    return (await res.json()) as T;
  } catch {
    throw new StorageError("network", "Bad response");
  }
}

interface GistJson {
  files?: Record<
    string,
    { content?: string; truncated?: boolean; raw_url?: string }
  >;
  history?: Array<{ version: string }>;
}

async function readGist(id: string, token: string) {
  const g = await json<GistJson>(await gh(token, `/gists/${id}`));
  const f = g.files?.[FILE];
  if (!f) throw new StorageError("not-found", `${FILE} missing in gist`);
  let text = f.content ?? "";
  if (f.truncated && f.raw_url) {
    try {
      const raw = await fetch(f.raw_url, { cache: "no-store" });
      if (!raw.ok) throw new StorageError("network", `HTTP ${raw.status}`);
      text = await raw.text();
    } catch (e) {
      throw e instanceof StorageError
        ? e
        : new StorageError("network", "Network error");
    }
  }
  return { text, version: g.history?.[0]?.version ?? null };
}

export function gistAdapter(gistId: string, token: string): StorageAdapter {
  return {
    label: "GitHub Gist",
    canWrite: true,
    load: () => readGist(gistId, token),
    async save(text, baseVersion) {
      const g = await json<GistJson>(await gh(token, `/gists/${gistId}`));
      // ponytail: check-then-write race window; gists have no If-Match
      if ((g.history?.[0]?.version ?? null) !== baseVersion) {
        throw new StorageError("conflict", "Gist changed");
      }
      const res = await gh(token, `/gists/${gistId}`, {
        method: "PATCH",
        body: JSON.stringify({ files: { [FILE]: { content: text } } }),
      });
      const out = await json<GistJson>(res);
      return { version: out.history?.[0]?.version ?? null };
    },
  };
}

export async function createGist(token: string, text: string): Promise<string> {
  const res = await gh(token, "/gists", {
    method: "POST",
    body: JSON.stringify({
      description: "Linkr bookmarks",
      public: false,
      files: { [FILE]: { content: text } },
    }),
  });
  return (await json<{ id: string }>(res)).id;
}

/** True only when GitHub says the repo is public (anyone can read its files). */
export async function isPublicRepo(owner: string, repo: string, token: string): Promise<boolean> {
  const r = await gh(token, `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`);
  return (await json<{ private?: boolean }>(r)).private === false;
}

export function githubFileAdapter(
  cfg: { owner: string; repo: string; path: string; branch: string },
  token: string,
): StorageAdapter {
  const url = `/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${cfg.path
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
  return {
    label: `${cfg.owner}/${cfg.repo}`,
    canWrite: true,
    async load() {
      const j = await json<{
        content?: unknown;
        encoding?: string;
        sha: string;
      }>(await gh(token, `${url}?ref=${encodeURIComponent(cfg.branch)}`));
      if (j.encoding !== "base64" || typeof j.content !== "string") {
        throw new StorageError("unsupported", "File too large or not a file");
      }
      return { text: fromB64(j.content), version: j.sha };
    },
    async save(text, baseVersion) {
      const res = await gh(token, url, {
        method: "PUT",
        body: JSON.stringify({
          message: "chore: update linkr.yaml",
          content: toB64(text),
          sha: baseVersion ?? undefined,
          branch: cfg.branch,
        }),
      });
      return {
        version: (await json<{ content: { sha: string } }>(res)).content.sha,
      };
    },
  };
}

/** The token's account and classic scopes (null: no X-OAuth-Scopes header, e.g. a fine-grained token). */
export async function tokenInfo(token: string): Promise<{ login: string; scopes: string[] | null }> {
  const r = await gh(token, "/user");
  const h = r.headers.get("x-oauth-scopes");
  const login = (await json<{ login?: string }>(r)).login ?? "";
  return { login, scopes: h === null ? null : h.split(",").map((s) => s.trim()).filter(Boolean) };
}

/** Whether the token may push to the repo (from its permissions), and whether the repo is private. */
export async function repoAccess(owner: string, repo: string, token: string): Promise<{ push: boolean; private: boolean; scopes: string[] | null }> {
  const r = await gh(token, `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`);
  const h = r.headers.get("x-oauth-scopes");
  const j = await json<{ private?: boolean; permissions?: { push?: boolean } }>(r);
  const scopes = h === null ? null : h.split(",").map((s) => s.trim()).filter(Boolean);
  return { push: !!j.permissions?.push, private: j.private !== false, scopes };
}

/** The Gist owner's login, or null when GitHub doesn't say. */
export async function gistOwner(id: string, token: string): Promise<string | null> {
  const j = await json<{ owner?: { login?: string } }>(await gh(token, `/gists/${id}`));
  return j.owner?.login ?? null;
}
