const assert = require("node:assert/strict");
const { mkdtemp, rm } = require("node:fs/promises");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const { GetMeClient } = require("../dist");

async function fixture(t, respond) {
  t.mock.method(console, "error", () => {});
  const directory = await mkdtemp(path.join(os.tmpdir(), "getme-js-"));
  const socket = path.join(directory, "core.sock");
  const requests = [];
  const server = http.createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const text = Buffer.concat(chunks).toString("utf8");
    const captured = {
      method: request.method,
      url: new URL(request.url, "http://unix"),
      body: text ? JSON.parse(text) : undefined,
      contentType: request.headers["content-type"],
    };
    requests.push(captured);
    const result = respond(captured);
    response.writeHead(result.status || 200, {
      "Content-Type": typeof result.body === "string" ? "text/plain" : "application/json",
    });
    response.end(typeof result.body === "string" ? result.body : JSON.stringify(result.body));
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(socket, resolve);
  });
  const previousSocket = process.env.GETME_SOCKET_PATH;
  process.env.GETME_SOCKET_PATH = socket;
  const client = new GetMeClient();
  if (previousSocket === undefined) delete process.env.GETME_SOCKET_PATH;
  else process.env.GETME_SOCKET_PATH = previousSocket;
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await rm(directory, { recursive: true, force: true });
  });
  return { client, requests };
}

test("single-key requests use core methods, paths and payloads", async t => {
  const { client, requests } = await fixture(t, request => ({
    body: request.method === "GET" ? "hello" : "Success\n",
  }));
  const key = "user+admin &=/雪";
  await client.put(key, "hello");
  assert.equal(await client.get(key), "hello");
  await client.delete(key);
  await client.clearStore();
  assert.deepEqual(requests.map(r => [r.method, r.url.pathname]), [
    ["POST", "/put"], ["GET", "/get"], ["DELETE", "/delete"], ["DELETE", "/clearStore"],
  ]);
  assert.deepEqual(requests[0].body, { key, value: "hello" });
  assert.equal(requests[0].contentType, "application/json");
  assert.equal(requests[1].url.searchParams.get("key"), key);
  assert.equal(requests[2].url.searchParams.get("key"), key);
  assert.equal(requests[3].body, undefined);
});

test("get preserves JSON-looking text and getJson parses it exactly once", async t => {
  const { client, requests } = await fixture(t, request => ({
    body: request.method === "POST" ? "Stored\n" : request.url.searchParams.get("key"),
  }));
  for (const raw of ['{"name":"Ada"}', '[1,"two"]', '42', 'true', 'null', '"hello"']) {
    assert.equal(await client.get(raw), raw);
    assert.deepEqual(await client.getJson(raw), JSON.parse(raw));
  }
  await client.putJson("profile", { name: "Ada" });
  assert.deepEqual(requests.at(-1).body, { key: "profile", value: '{"name":"Ada"}' });
  await assert.rejects(client.getJson("invalid json"), SyntaxError);
});

test("batch requests preserve partial successes, missing keys and per-key errors", async t => {
  const getResult = { found: { key1: "007" }, notFound: ["missing"], errors: { key2: "read failed" } };
  const writeResult = { successful: 1, failed: { key2: "write failed" } };
  const { client, requests } = await fixture(t, request => ({
    body: request.url.pathname === "/batch-get" ? getResult : writeResult,
  }));
  assert.deepEqual(await client.batchPut({ key1: "value1", key2: "value2" }), writeResult);
  assert.deepEqual(await client.batchGet(["key1", "missing"]), getResult);
  assert.deepEqual(await client.batchDelete(["key1", "key2"]), writeResult);
  assert.deepEqual(requests.map(r => [r.method, r.url.pathname, r.body]), [
    ["POST", "/batch-put", { key1: "value1", key2: "value2" }],
    ["POST", "/batch-get", { keys: ["key1", "missing"] }],
    ["DELETE", "/batch-delete", { keys: ["key1", "key2"] }],
  ]);
});

test("HTTP errors are propagated for single and batch operations", async t => {
  const { client } = await fixture(t, request => ({
    status: request.url.pathname === "/get" ? 404 : 400,
    body: "core error",
  }));
  for (const operation of [
    () => client.get("missing"), () => client.put("", ""), () => client.delete(""),
    () => client.clearStore(), () => client.batchPut({}),
    () => client.batchGet([]), () => client.batchDelete([]),
  ]) {
    await assert.rejects(operation, error =>
      error.response && [400, 404].includes(error.response.status) && error.response.data === "core error"
    );
  }
});
