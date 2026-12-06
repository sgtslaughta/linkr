import { StorageError, type StorageAdapter } from "./types";

const FILE = "linkr.yaml";

const decode = (s: string) => {
  try {
    return fromB64(s);
  } catch {
    throw new StorageError("network", "Bad response");
  }
};

const fromB64 = (s: string) =>
  new TextDecoder().decode(
    Uint8Array.from(atob(s.replace(/\s/g, "")), (c) => c.charCodeAt(0)),
  );

const json = async (res: Response) => {
  try {
    return await res.json();
  } catch {
    throw new StorageError("network", "Bad response");
  }
};

/** https, or plain http only for localhost. Tokens never go over cleartext to a remote host. */
export const secureHost = (host: string): boolean =>
  /^https:\/\//.test(host) ||
  /^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(host);

function api(host: string, token: string) {
  if (!secureHost(host)) {
    throw new StorageError("auth", "GitLab host must use https");
  }
  const base = `${host.replace(/\/$/, "")}/api/v4`;
  return async (
    path: string,
    init: { method?: string; body?: unknown } = {},
  ): Promise<Response> => {
    const headers: Record<string, string> = { "PRIVATE-TOKEN": token };
    if (init.body !== undefined) headers["Content-Type"] = "application/json";
    let res: Response;
    try {
      res = await fetch(`${base}${path}`, {
        method: init.method ?? "GET",
        headers,
        cache: "no-store",
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
      });
    } catch {
      throw new StorageError("network", "Network error");
    }
    if (res.ok) return res;
    if (res.status === 401 || res.status === 403)
      throw new StorageError("auth", "Access denied");
    if (res.status === 404) throw new StorageError("not-found", "Not found");
    if (res.status === 409 || res.status === 412)
      throw new StorageError("conflict", "Remote changed");
    if (
      res.status === 400 &&
      /changed/i.test(await res.text().catch(() => ""))
    ) {
      throw new StorageError("conflict", "Remote changed");
    }
    throw new StorageError("network", `HTTP ${res.status}`);
  };
}

export async function createSnippet(
  host: string,
  token: string,
  text: string,
): Promise<string> {
  const res = await api(host, token)("/snippets", {
    method: "POST",
    body: {
      title: FILE,
      visibility: "private",
      files: [{ file_path: FILE, content: text }],
    },
  });
  return String((await json(res)).id);
}

export function gitlabSnippetAdapter(
  host: string,
  snippetId: string,
  token: string,
): StorageAdapter {
  const call = api(host, token);
  const root = `/snippets/${encodeURIComponent(snippetId)}`;
  return {
    label: `GitLab snippet ${snippetId}`,
    canWrite: true,
    async load() {
      const meta = await json(await call(root));
      const text = await (await call(`${root}/files/main/${FILE}/raw`)).text();
      return { text, version: meta.updated_at };
    },
    async save(text, baseVersion) {
      // ponytail: check-then-PUT has a small race window; GitLab snippets have no atomic precondition
      const meta = await json(await call(root));
      if (meta.updated_at !== baseVersion)
        throw new StorageError("conflict", "Remote changed");
      const res = await call(root, {
        method: "PUT",
        body: { files: [{ action: "update", file_path: FILE, content: text }] },
      });
      return { version: (await json(res)).updated_at };
    },
  };
}

export function gitlabFileAdapter(
  cfg: { host: string; projectId: string; path: string; branch: string },
  token: string,
): StorageAdapter {
  const call = api(cfg.host, token);
  const url = `/projects/${encodeURIComponent(cfg.projectId)}/repository/files/${encodeURIComponent(cfg.path)}`;
  const get = async () =>
    json(await call(`${url}?ref=${encodeURIComponent(cfg.branch)}`));
  return {
    label: `GitLab ${cfg.path}`,
    canWrite: true,
    async load() {
      const f = await get();
      return { text: decode(f.content), version: f.last_commit_id };
    },
    async save(text, baseVersion) {
      await call(url, {
        method: baseVersion === null ? "POST" : "PUT",
        body: {
          branch: cfg.branch,
          content: text,
          commit_message: "chore: update linkr.yaml",
          ...(baseVersion === null ? {} : { last_commit_id: baseVersion }),
        },
      });
      const f = await get();
      // GET may reflect another writer's commit; never adopt its id for our content
      if (decode(f.content) !== text)
        throw new StorageError("conflict", "Remote changed");
      return { version: f.last_commit_id };
    },
  };
}

/** GitLab access levels: 10 Guest, 20 Reporter, 30 Developer, 40 Maintainer, 50 Owner. */
export const ACCESS_NAME: Record<number, string> = { 0: "No access", 5: "Minimal", 10: "Guest", 20: "Reporter", 30: "Developer", 40: "Maintainer", 50: "Owner" };

/** The token user's highest access level on the project (direct or through its group). */
export async function projectAccessLevel(host: string, projectId: string, token: string): Promise<number> {
  const p = await json(await api(host, token)(`/projects/${encodeURIComponent(projectId)}`));
  const lvl = (a: unknown) => (a && typeof a === "object" && typeof (a as { access_level?: unknown }).access_level === "number" ? (a as { access_level: number }).access_level : 0);
  return Math.max(lvl(p?.permissions?.project_access), lvl(p?.permissions?.group_access));
}

/** The token's user id. */
export async function gitlabUserId(host: string, token: string): Promise<number> {
  return Number((await json(await api(host, token)("/user")))?.id);
}

/** The snippet author's user id. */
export async function snippetAuthorId(host: string, id: string, token: string): Promise<number> {
  return Number((await json(await api(host, token)(`/snippets/${encodeURIComponent(id)}`)))?.author?.id);
}
