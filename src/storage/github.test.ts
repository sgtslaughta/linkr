import { afterEach, describe, expect, it, vi } from "vitest";
import { createGist, gistAdapter, githubFileAdapter, isPublicRepo } from "./github";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
const b64 = (s: string) => {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
};
const mock = (...rs: Array<Response | Error>) => {
  const f = vi.fn();
  rs.forEach((r) =>
    r instanceof Error
      ? f.mockRejectedValueOnce(r)
      : f.mockResolvedValueOnce(r),
  );
  vi.stubGlobal("fetch", f);
  return f;
};
afterEach(() => vi.unstubAllGlobals());

const gistBody = {
  files: { "linkr.yaml": { content: "a: 1" } },
  history: [{ version: "v1" }],
};
const repo = { owner: "o", repo: "r", path: "linkr.yaml", branch: "main" };

describe("gistAdapter", () => {
  it("loads content and version", async () => {
    const f = mock(json(gistBody));
    expect(await gistAdapter("g1", "tok").load()).toEqual({
      text: "a: 1",
      version: "v1",
    });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("https://api.github.com/gists/g1");
    expect(init.headers.Authorization).toBe("Bearer tok");
  });
  it("fetches raw_url when truncated", async () => {
    const f = mock(
      json({
        files: { "linkr.yaml": { truncated: true, raw_url: "https://raw/x" } },
        history: [{ version: "v1" }],
      }),
      new Response("big"),
    );
    expect((await gistAdapter("g1", "t").load()).text).toBe("big");
    expect(f.mock.calls[1][0]).toBe("https://raw/x");
    expect(JSON.stringify(f.mock.calls[1][1] ?? {})).not.toMatch(
      /authorization/i,
    );
  });
  it("stale save conflicts without PATCH", async () => {
    const f = mock(json(gistBody));
    await expect(gistAdapter("g1", "t").save("x", "old")).rejects.toMatchObject(
      { code: "conflict" },
    );
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("saves and returns new version", async () => {
    const f = mock(json(gistBody), json({ history: [{ version: "v2" }] }));
    expect(await gistAdapter("g1", "t").save("x", "v1")).toEqual({
      version: "v2",
    });
    const [, init] = f.mock.calls[1];
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body)).toEqual({
      files: { "linkr.yaml": { content: "x" } },
    });
  });
  it("bypasses http cache", async () => {
    const f = mock(json(gistBody));
    await gistAdapter("g1", "t").load();
    expect(f.mock.calls[0][1].cache).toBe("no-store");
  });
  it("maps rate limits to network, other 403 to auth", async () => {
    const rl = (status: number, headers: Record<string, string>) =>
      new Response("{}", { status, headers });
    for (const r of [
      () => rl(403, { "x-ratelimit-remaining": "0" }),
      () => rl(403, { "retry-after": "30" }),
      () => rl(429, {}),
    ]) {
      mock(r());
      await expect(gistAdapter("g", "t").load()).rejects.toMatchObject({
        code: "network",
        message: "GitHub rate limit, try again later",
      });
    }
    mock(rl(403, { "x-ratelimit-remaining": "9" }));
    await expect(gistAdapter("g", "t").load()).rejects.toMatchObject({
      code: "auth",
    });
  });
  it("bad JSON -> network", async () => {
    mock(new Response("<html>"));
    await expect(gistAdapter("g", "t").load()).rejects.toMatchObject({
      code: "network",
      message: "Bad response",
    });
  });
  it("maps errors", async () => {
    mock(json({}, 401));
    await expect(gistAdapter("g", "t").load()).rejects.toMatchObject({
      code: "auth",
    });
    mock(json({}, 404));
    await expect(gistAdapter("g", "t").load()).rejects.toMatchObject({
      code: "not-found",
    });
    mock(new TypeError("x"));
    await expect(gistAdapter("g", "t").load()).rejects.toMatchObject({
      code: "network",
    });
  });
});

describe("createGist", () => {
  it("posts a secret gist and returns id", async () => {
    const f = mock(json({ id: "new1" }, 201));
    expect(await createGist("t", "hi")).toBe("new1");
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("https://api.github.com/gists");
    expect(JSON.parse(init.body)).toMatchObject({
      public: false,
      files: { "linkr.yaml": { content: "hi" } },
    });
  });
});

describe("githubFileAdapter", () => {
  it("loads and decodes UTF-8, version = sha", async () => {
    const f = mock(
      json({
        content: b64("Café ☕").replace(/(.{8})/g, "$1\n"),
        sha: "s1",
        encoding: "base64",
      }),
    );
    expect(await githubFileAdapter(repo, "t").load()).toEqual({
      text: "Café ☕",
      version: "s1",
    });
    expect(f.mock.calls[0][0]).toBe(
      "https://api.github.com/repos/o/r/contents/linkr.yaml?ref=main",
    );
  });
  it("save sends sha and encoded content", async () => {
    const f = mock(json({ content: { sha: "s2" } }));
    expect(await githubFileAdapter(repo, "t").save("Café ☕", "s1")).toEqual({
      version: "s2",
    });
    const [, init] = f.mock.calls[0];
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body)).toEqual({
      message: "chore: update linkr.yaml",
      content: b64("Café ☕"),
      sha: "s1",
      branch: "main",
    });
  });
  it.each([409, 422])("%i -> conflict", async (s) => {
    mock(json({}, s));
    await expect(
      githubFileAdapter(repo, "t").save("x", "s"),
    ).rejects.toMatchObject({
      code: "conflict",
    });
  });
  it("non-base64 content (large file/dir) -> unsupported", async () => {
    mock(json({ content: "", encoding: "none", sha: "s" }));
    await expect(githubFileAdapter(repo, "t").load()).rejects.toMatchObject({
      code: "unsupported",
    });
    mock(json([{ name: "x" }]));
    await expect(githubFileAdapter(repo, "t").load()).rejects.toMatchObject({
      code: "unsupported",
    });
  });
  it("encodes path segments", async () => {
    const f = mock(json({ content: b64("x"), sha: "s", encoding: "base64" }));
    await githubFileAdapter({ ...repo, path: "my dir/a b.yaml" }, "t").load();
    expect(f.mock.calls[0][0]).toBe(
      "https://api.github.com/repos/o/r/contents/my%20dir/a%20b.yaml?ref=main",
    );
  });
  it("401 -> auth", async () => {
    mock(json({}, 401));
    await expect(githubFileAdapter(repo, "t").load()).rejects.toMatchObject({
      code: "auth",
    });
  });
});

describe("isPublicRepo", () => {
  it("is true only for private === false", async () => {
    const f = mock(json({ private: false }), json({ private: true }));
    expect(await isPublicRepo("o", "r", "t")).toBe(true);
    expect(f.mock.calls[0][0]).toBe("https://api.github.com/repos/o/r");
    expect(await isPublicRepo("o", "r", "t")).toBe(false);
  });
});
