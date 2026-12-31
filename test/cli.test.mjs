import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createServer } from "node:http";
import test from "node:test";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { request } from "../src/client.mjs";

const run = promisify(execFile);
const bin = fileURLToPath(new URL("../bin/creatoros.mjs", import.meta.url));
const exampleKey = "fixture";
const exampleToken = "mock";

async function cli(args, env = {}) {
  try {
    const result = await run(process.execPath, [bin, ...args], {
      timeout: 5000,
      env: { ...process.env, CREATOROS_URL: "", CREATOROS_API_KEY: "", CREATOROS_TOKEN: "", ...env },
    });
    return { ...result, code: 0 };
  } catch (error) {
    if (error.killed || typeof error.code !== "number") throw error;
    return error;
  }
}

async function fixture(t, handler) {
  const server = createServer(handler);
  await new Promise((resolve, reject) => server.listen(0, "127.0.0.1", resolve).once("error", reject));
  t.after(() => new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections();
  }));
  return `http://127.0.0.1:${server.address().port}`;
}

function send(res, body, status = 200) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

function assertFailure(result, exitCode, code) {
  assert.equal(result.code, exitCode);
  assert.equal(result.stderr, "");
  const output = JSON.parse(result.stdout);
  assert.equal(output.ok, false);
  assert.equal(output.error.code, code);
}

test("version and help work without network or config", async () => {
  const version = await cli(["--version", "--json"]);
  assert.equal(version.code, 0);
  assert.deepEqual(JSON.parse(version.stdout), { ok: true, command: "version", data: { version: "1.4.2" } });
  const versionText = await cli(["--version"]);
  const help = await cli(["--help"]);
  assert.equal(versionText.stdout.trim(), "creatoros-cli 1.4.2");
  assert.equal(help.stdout.split("\n")[0], versionText.stdout.trim());
  assert.match(help.stdout, /articles get/);
});

test("status and account checks return only their public fields", async (t) => {
  const calls = [];
  const origin = await fixture(t, (req, res) => {
    calls.push([req.method, req.url, req.headers.authorization, req.headers["x-creatoros-key"]]);
    send(res, { ok: true, debug: "private fixture" });
  });
  const env = { CREATOROS_URL: origin, CREATOROS_API_KEY: exampleKey, CREATOROS_TOKEN: exampleToken };
  assert.deepEqual(JSON.parse((await cli(["status", "--json"], env)).stdout).data, { reachable: true });
  assert.deepEqual(JSON.parse((await cli(["auth", "status", "--json"], env)).stdout).data, { authenticated: true });
  assert.deepEqual(calls, [
    ["GET", "/api/health", undefined, undefined],
    ["GET", "/api/auth/me", `Bearer ${exampleKey}`, exampleKey],
  ]);
});

test("status requires a positive boolean from the health endpoint", async (t) => {
  let body;
  const origin = await fixture(t, (_req, res) => send(res, body));
  const args = ["status", "--url", origin, "--json"];
  for (const [payload, error] of [
    [{}, "INVALID_RESPONSE"],
    [{ status: "unhealthy" }, "INVALID_RESPONSE"],
    [{ ok: "true", healthy: 1 }, "INVALID_RESPONSE"],
    [{ ok: false }, "UNHEALTHY"],
    [{ healthy: false }, "UNHEALTHY"],
    [{ ok: false, healthy: true }, undefined],
    [{ ok: true, healthy: false }, undefined],
  ]) {
    body = payload;
    const result = await cli(args);
    if (error) assertFailure(result, 1, error);
    else {
      assert.equal(result.code, 0);
      assert.deepEqual(JSON.parse(result.stdout), { ok: true, command: "status", data: { reachable: true } });
    }
  }
});

test("auth status accepts explicit authentication or the legacy ok-only response", async (t) => {
  let body;
  const origin = await fixture(t, (_req, res) => send(res, body));
  const args = ["auth", "status", "--url", origin, "--json"];
  for (const [payload, accepted] of [
    [{}, false],
    [{ user: null }, false],
    [{ ok: "true" }, false],
    [{ authenticated: false, ok: true }, false],
    [{ authenticated: null, ok: true }, false],
    [{ authenticated: "true", ok: true }, false],
    [{ authenticated: true, ok: false }, true],
    [{ ok: true }, true],
  ]) {
    body = payload;
    const result = await cli(args, { CREATOROS_TOKEN: exampleToken });
    if (!accepted) assertFailure(result, 3, "AUTH_REQUIRED");
    else {
      assert.equal(result.code, 0);
      assert.deepEqual(JSON.parse(result.stdout), { ok: true, command: "auth status", data: { authenticated: true } });
    }
  }
});

test("invalid credentials are redacted before any authenticated request", async (t) => {
  const calls = [];
  const origin = await fixture(t, (req, res) => {
    calls.push([req.url, req.headers.authorization, req.headers["x-creatoros-key"]]);
    send(res, { ok: true });
  });
  const args = ["auth", "status", "--url", origin, "--json"];
  for (const env of [
    { CREATOROS_API_KEY: "sensitiveFixture\r\nX-Test: sample", CREATOROS_TOKEN: exampleToken },
    { CREATOROS_API_KEY: "sensitiveFixture\n" },
    { CREATOROS_API_KEY: "sensitiveFixture  " },
    { CREATOROS_API_KEY: "  " },
    { CREATOROS_TOKEN: "sensitiveFixture凭据" },
    { CREATOROS_TOKEN: "sensitiveFixture\tvalue" },
    { CREATOROS_TOKEN: "sensitiveFixture\x7F" },
  ]) {
    const result = await cli(args, env);
    assertFailure(result, 2, "CONFIG");
    assert.doesNotMatch(result.stdout, /sensitiveFixture|X-Test|凭据/);
  }
  assert.deepEqual(calls, []);
  const status = await cli(["status", "--url", origin, "--json"], { CREATOROS_API_KEY: "invalid value" });
  const valid = await cli(args, { CREATOROS_API_KEY: "!example~" });
  assert.equal(status.code, 0);
  assert.equal(valid.code, 0);
  assert.deepEqual(calls, [
    ["/api/health", undefined, undefined],
    ["/api/auth/me", "Bearer !example~", "!example~"],
  ]);
});

test("article and job reads follow endpoint mapping and project user-facing fields", async (t) => {
  const paths = [];
  const article = { slug: "示例", title: "Example", hidden: "private fixture",
    content: { sections: [{ title: "Example section", paragraphs: ["Paragraph"], hidden: "private fixture" }] } };
  const origin = await fixture(t, (req, res) => {
    paths.push([req.method, req.url, req.headers.authorization, req.headers["x-creatoros-key"]]);
    if (req.url === "/api/articles") send(res, { items: [article] });
    else if (req.url.startsWith("/api/articles/")) send(res, article);
    else send(res, { job: { status: "done", articleSlug: "示例", hidden: "private fixture" } });
  });
  const env = { CREATOROS_TOKEN: exampleToken };
  for (const args of [["articles", "list"], ["articles", "get", "示例"], ["jobs", "get", "job-1"]]) {
    const result = await cli([...args, "--url", origin, "--json"], env);
    assert.equal(result.code, 0);
    assert.equal(result.stderr, "");
    assert.equal(JSON.parse(result.stdout).ok, true);
    assert.doesNotMatch(result.stdout, /private fixture/);
  }
  assert.deepEqual(paths, ["/api/articles", "/api/articles/%E7%A4%BA%E4%BE%8B", "/api/article-jobs/job-1"]
    .map((url) => ["GET", url, `Bearer ${exampleToken}`, undefined]));
});

test("article content drops non-object sections and projects the remaining objects", async (t) => {
  const origin = await fixture(t, (_req, res) => send(res, {
    slug: "fixture",
    content: {
      intro: ["Opening", null],
      sections: [null, "bad", 42, true, [{ title: "array" }], {
        title: "Section", highlight: "Example", paragraphs: [1, "Paragraph", {}, null], hidden: "private fixture",
      }, { paragraphs: "malformed" }],
      outro: "malformed",
    },
  }));
  const result = await cli(["articles", "get", "fixture", "--url", origin, "--json"], { CREATOROS_TOKEN: exampleToken });
  assert.equal(result.code, 0);
  assert.deepEqual(JSON.parse(result.stdout).data, {
    slug: "fixture",
    content: { intro: ["Opening"], sections: [
      { title: "Section", highlight: "Example", paragraphs: ["Paragraph"] },
      { paragraphs: [] },
    ], outro: [] },
  });
});

test("unsafe configuration, identifiers and write commands stop before networking", async (t) => {
  let calls = 0;
  const origin = await fixture(t, (_req, res) => { calls++; send(res, {}); });
  for (const args of [
    ["articles", "delete", "example"],
    ["articles", "get", ".."],
    ["articles", "get", "%2F"],
    ["status", "--url", "http://example.org"],
  ]) assert.equal((await cli([...args, "--json"], { CREATOROS_URL: origin })).code, 2);
  assert.equal((await cli(["articles", "list", "--json"], { CREATOROS_URL: origin })).code, 3);
  assert.equal(calls, 0);
});

test("redirects cannot carry credentials and upstream errors are redacted", async (t) => {
  let redirected = 0;
  const target = await fixture(t, (_req, res) => { redirected++; send(res, {}); });
  const origin = await fixture(t, (req, res) => {
    if (req.url === "/api/auth/me") {
      res.writeHead(302, { Location: target });
      res.end();
    } else send(res, { error: "private fixture" }, 403);
  });
  const env = { CREATOROS_URL: origin, CREATOROS_TOKEN: exampleToken };
  const redirect = await cli(["auth", "status", "--json"], env);
  assert.equal(JSON.parse(redirect.stdout).error.code, "NETWORK_ERROR");
  assert.equal(redirected, 0);
  const denied = await cli(["articles", "list", "--json"], env);
  assert.equal(denied.code, 3);
  assert.doesNotMatch(denied.stdout, /private fixture/);
});

test("wrong response format, malformed JSON and stalled bodies fail", async (t) => {
  const origin = await fixture(t, (req, res) => {
    if (req.url.endsWith("plain")) return res.end("text");
    res.writeHead(200, { "Content-Type": "application/json" });
    if (req.url.endsWith("bad")) return res.end("{");
    res.write("{");
  });
  for (const endpoint of ["/plain", "/bad"]) {
    await assert.rejects(request(endpoint, { origin, timeoutMs: 1000 }), { code: "INVALID_RESPONSE" });
  }
  await assert.rejects(request("/slow", { origin, timeoutMs: 40 }), { code: "TIMEOUT" });
});

test("JSON is allowed at the byte limit and rejected when a chunked body crosses it", async (t) => {
  const limit = 5 * 1024 * 1024;
  const prefix = Buffer.from('{"ok":true,"name":"界"}');
  const body = Buffer.alloc(limit, 0x20);
  prefix.copy(body);
  const origin = await fixture(t, (req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.write(body);
    if (req.url === "/exact") return res.end();
    // Leave the stream open after one excess byte to prove failure before EOF.
    res.write(" ");
  });
  assert.deepEqual(await request("/exact", { origin }), { ok: true, name: "界" });
  const result = await cli(["status", "--url", origin, "--json"]);
  assertFailure(result, 1, "INVALID_RESPONSE");
  assert.match(result.stdout, /larger than 5 MiB/);
});

test("the byte limit also applies after decompression and before UTF-8 decoding", async (t) => {
  const expanded = JSON.stringify({ ok: true, padding: "界".repeat(2 * 1024 * 1024) });
  const compressed = gzipSync(expanded);
  const origin = await fixture(t, (_req, res) => {
    res.writeHead(200, {
      "Content-Type": "application/json", "Content-Encoding": "gzip", "Content-Length": compressed.length,
    });
    res.end(compressed);
  });
  await assert.rejects(request("/gzip", { origin }), {
    code: "INVALID_RESPONSE", message: /larger than 5 MiB/,
  });
});
