import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createSnippet,
  gitlabFileAdapter,
  gitlabSnippetAdapter,
} from "./gitlab";

afterEach(() => vi.unstubAllGlobals());

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status });
const b64 = (s: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const mock = (...rs: Array<Response | Error>) => {
  const f = vi.fn();
  for (const r of rs) {
    if (r instanceof Error) f.mockRejectedValueOnce(r);
    else f.mockResolvedValueOnce(r);
  }
  vi.stubGlobal("fetch", f);
  return f;
};

describe("gitlabSnippetAdapter", () => {
  const a = gitlabSnippetAdapter("https://gl.test/", "7", "tok");
  it("loads text and updated_at", async () => {
    const f = mock(json({ updated_at: "T1" }), new Response("a: é"));
    expect(await a.load()).toEqual({ text: "a: é", version: "T1" });
    expect(f.mock.calls[0][0]).toBe("https://gl.test/api/v4/snippets/7");
    expect(f.mock.calls[1][0]).toBe(
      "https://gl.test/api/v4/snippets/7/files/main/linkr.yaml/raw",
    );
    expect(f.mock.calls[0][1].headers["PRIVATE-TOKEN"]).toBe("tok");
  });
  it("conflicts on stale version", async () => {
    mock(json({ updated_at: "T2" }));
    await expect(a.save("x", "T1")).rejects.toMatchObject({ code: "conflict" });
  });
  it("saves with PUT and returns new updated_at", async () => {
    const f = mock(json({ updated_at: "T1" }), json({ updated_at: "T2" }));
    expect(await a.save("x", "T1")).toEqual({ version: "T2" });
    const [, init] = f.mock.calls[1];
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body)).toEqual({
      files: [{ action: "update", file_path: "linkr.yaml", content: "x" }],
    });
  });
  it("maps 401 to auth, 404 to not-found, fetch failure to network", async () => {
    mock(json({}, 401));
    await expect(a.load()).rejects.toMatchObject({ code: "auth" });
    mock(json({}, 404));
    await expect(a.load()).rejects.toMatchObject({ code: "not-found" });
    mock(new TypeError("x"));
    await expect(a.load()).rejects.toMatchObject({ code: "network" });
  });
});

describe("createSnippet", () => {
  it("posts a private snippet and returns id", async () => {
    const f = mock(json({ id: 42 }, 201));
    expect(await createSnippet("https://gl.test", "tok", "x")).toBe("42");
    const body = JSON.parse(f.mock.calls[0][1].body);
    expect(body.visibility).toBe("private");
    expect(body.files).toEqual([{ file_path: "linkr.yaml", content: "x" }]);
  });
});

describe("gitlabFileAdapter", () => {
  const cfg = {
    host: "https://gl.test",
    projectId: "9",
    path: "a/linkr.yaml",
    branch: "main",
  };
  const a = gitlabFileAdapter(cfg, "tok");
  it("decodes utf-8 base64 and returns last_commit_id", async () => {
    const f = mock(json({ content: b64("t: ü"), last_commit_id: "c1" }));
    expect(await a.load()).toEqual({ text: "t: ü", version: "c1" });
    expect(f.mock.calls[0][0]).toBe(
      "https://gl.test/api/v4/projects/9/repository/files/a%2Flinkr.yaml?ref=main",
    );
  });
  it("PUT body contains last_commit_id and returns new commit id", async () => {
    const f = mock(json({}), json({ content: b64("x"), last_commit_id: "c2" }));
    expect(await a.save("x", "c1")).toEqual({ version: "c2" });
    const [, init] = f.mock.calls[0];
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body)).toEqual({
      branch: "main",
      content: "x",
      commit_message: "chore: update linkr.yaml",
      last_commit_id: "c1",
    });
  });
  it('400 "changed" is conflict', async () => {
    mock(
      json({ message: "file has changed since you started editing it" }, 400),
    );
    await expect(a.save("x", "c1")).rejects.toMatchObject({ code: "conflict" });
  });
  it("401 is auth", async () => {
    mock(json({}, 401));
    await expect(a.load()).rejects.toMatchObject({ code: "auth" });
  });
  it("conflicts when post-PUT content differs", async () => {
    mock(json({}), json({ content: b64("theirs"), last_commit_id: "c9" }));
    await expect(a.save("x", "c1")).rejects.toMatchObject({ code: "conflict" });
  });
  it("POSTs on create (null base) without last_commit_id", async () => {
    const f = mock(json({}), json({ content: b64("x"), last_commit_id: "c1" }));
    await a.save("x", null);
    expect(f.mock.calls[0][1].method).toBe("POST");
    expect(JSON.parse(f.mock.calls[0][1].body)).not.toHaveProperty(
      "last_commit_id",
    );
  });
  it('400 without "changed" is network', async () => {
    mock(json({ message: "bad" }, 400));
    await expect(a.save("x", "c1")).rejects.toMatchObject({ code: "network" });
  });
  it("bad json is network", async () => {
    mock(new Response("<html>"));
    await expect(a.load()).rejects.toMatchObject({
      code: "network",
      message: "Bad response",
    });
  });
});

describe("transport safety", () => {
  it("sends cache no-store", async () => {
    const f = mock(json({ updated_at: "T" }), new Response("x"));
    await gitlabSnippetAdapter("https://gl.test", "7", "t").load();
    expect(f.mock.calls[0][1].cache).toBe("no-store");
  });
  it("rejects non-https hosts before fetch", async () => {
    const f = mock();
    expect(() => gitlabSnippetAdapter("http://gl.test", "7", "t")).toThrow(
      /https/,
    );
    expect(() =>
      gitlabFileAdapter(
        { host: "http://gl.test", projectId: "1", path: "p", branch: "b" },
        "t",
      ),
    ).toThrow(/https/);
    await expect(
      createSnippet("http://gl.test", "t", "x"),
    ).rejects.toMatchObject({ code: "auth" });
    expect(f).not.toHaveBeenCalled();
  });
  it("allows localhost http", () => {
    expect(() =>
      gitlabSnippetAdapter("http://localhost:8080", "7", "t"),
    ).not.toThrow();
    expect(() =>
      gitlabSnippetAdapter("http://127.0.0.1", "7", "t"),
    ).not.toThrow();
  });
});
