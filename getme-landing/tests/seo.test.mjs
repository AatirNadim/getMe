import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { readFile } from "node:fs/promises";
import { setTimeout } from "node:timers/promises";
import { after, before, describe, test } from "node:test";

const productionUrl = "https://getme.aatirnadim.dev/";
const isPreview = process.env.VERCEL_ENV === "preview";
let server;
let baseUrl;
let html;
let head;
let output = "";

function attributes(tag) {
  return Object.fromEntries(
    [...tag.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, name, value]) => [
      name,
      value.replaceAll("&amp;", "&").replaceAll("&quot;", '"'),
    ]),
  );
}

function meta(name) {
  const tags = [...head.matchAll(/<meta\b[^>]*>/g)].map(([tag]) => attributes(tag));
  return tags.find((tag) => tag.name === name || tag.property === name)?.content;
}

async function get(path) {
  const response = await fetch(new URL(path, baseUrl));
  assert.equal(response.status, 200, `${path} must be publicly accessible`);
  return response;
}

describe("production landing SEO", () => {
  before(async () => {
    // Exercise the real production HTTP responses, without executing page scripts.
    const socket = createServer();
    await new Promise((resolve) => socket.listen(0, "127.0.0.1", resolve));
    const { port } = socket.address();
    await new Promise((resolve) => socket.close(resolve));
    baseUrl = `http://127.0.0.1:${port}`;
    server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    server.stdout.on("data", (chunk) => { output += chunk; });
    server.stderr.on("data", (chunk) => { output += chunk; });
    for (let attempt = 0; attempt < 100; attempt++) {
      if (server.exitCode !== null) throw new Error(output);
      try {
        html = await (await get("/")).text();
        head = html.match(/<head>([\s\S]*?)<\/head>/)?.[1];
        assert.ok(head, "metadata must be in the initial HTML head");
        return;
      } catch {
        await setTimeout(100);
      }
    }
    throw new Error(`Production server did not become ready:\n${output}`);
  });

  after(() => server?.kill());

  test("initial HTML has descriptive metadata and the production canonical", () => {
    assert.match(head, /<title>getMe — Local-first key-value store built in Go<\/title>/);
    assert.match(meta("description"), /local-first key-value store built in Go/);
    const canonical = [...head.matchAll(/<link\b[^>]*>/g)]
      .map(([tag]) => attributes(tag)).filter((tag) => tag.rel === "canonical");
    assert.deepEqual(canonical.map((tag) => new URL(tag.href).href), [productionUrl]);
    if (isPreview) {
      assert.match(meta("robots"), /noindex/);
      assert.match(meta("googlebot"), /noindex/);
    } else {
      assert.match(meta("robots"), /\bindex\b/);
      assert.doesNotMatch(meta("robots"), /noindex/);
    }
    assert.match(meta("googlebot"), /max-image-preview:large/);
    assert.ok(!html.includes("https://getme.dev"), "obsolete domain must not appear");
  });

  test("Open Graph and Twitter share a working 1200×630 branded image", async () => {
    assert.equal(meta("og:type"), "website");
    assert.equal(new URL(meta("og:url")).href, productionUrl);
    assert.equal(meta("og:site_name"), "getMe");
    assert.equal(meta("og:title"), meta("twitter:title"));
    assert.equal(meta("og:description"), meta("description"));
    assert.equal(meta("twitter:card"), "summary_large_image");
    assert.equal(meta("og:image:width"), "1200");
    assert.equal(meta("og:image:height"), "630");
    assert.match(meta("og:image:alt"), /getMe/);
    assert.match(meta("twitter:image:alt"), /getMe/);
    for (const name of ["og:image", "twitter:image"]) {
      const imageUrl = new URL(meta(name));
      assert.equal(imageUrl.origin, new URL(productionUrl).origin);
      const response = await get(imageUrl.pathname + imageUrl.search);
      assert.match(response.headers.get("content-type"), /image\/png/);
      const png = Buffer.from(await response.arrayBuffer());
      assert.equal(png.readUInt32BE(16), 1200);
      assert.equal(png.readUInt32BE(20), 630);
    }
  });

  test("robots and sitemap apply the production or preview indexing policy", async () => {
    const robots = await (await get("/robots.txt")).text();
    assert.match(robots, /User-Agent: \*/i);
    if (isPreview) {
      assert.match(robots, /^Disallow: \/$/m);
    } else {
      assert.match(robots, /^Allow: \/$/m);
      assert.doesNotMatch(robots, /^Disallow: \/$/m);
    }
    assert.match(robots, /Sitemap: https:\/\/getme\.aatirnadim\.dev\/sitemap\.xml/);
    const sitemap = await (await get("/sitemap.xml")).text();
    assert.deepEqual([...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(([, url]) => url), isPreview ? [] : [productionUrl]);
  });

  test("product information, accurate numbers, and navigation exist without JavaScript", () => {
    const content = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "");
    const headings = [...content.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)];
    assert.equal(headings.length, 1);
    assert.match(headings[0][1].replace(/<[^>]*>/g, " "), /getMe:.*High-Performance.*Key-Value Store/);
    for (const value of ["local-first", "Unix sockets", "4,663", "187", "AGPLv3", "getme-js-sdk", "getme-mcp-server"]) {
      assert.ok(content.includes(value), `${value} must be in the initial HTML`);
    }
    for (const label of ["Get Started", "View on GitHub", "Read the Documentation", "Download Binaries"]) {
      const link = [...content.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)]
        .find(([, , body]) => body.includes(label));
      assert.ok(link, `${label} must be a native link`);
      assert.ok(attributes(link[1]).href);
      assert.doesNotMatch(link[2], /<button/);
    }
    const ids = new Set([...content.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => id));
    for (const [, anchor] of content.matchAll(/href="#([^"]+)"/g)) {
      assert.ok(ids.has(anchor), `#${anchor} must have a destination`);
    }
    assert.doesNotMatch(content, /class="[^"]*(?:hero-entrance|perf-card|arch-feature|availability-card)[^"]*\bopacity-0\b/);
    assert.match(content, /<noscript><style>[\s\S]*parallax-section/);
  });

  test("structured data describes the real site, software, repository, and license", () => {
    const json = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
    assert.ok(json, "JSON-LD must be server-rendered");
    const data = JSON.parse(json);
    assert.equal(data["@context"], "https://schema.org");
    const website = data["@graph"].find((item) => item["@type"] === "WebSite");
    const software = data["@graph"].find((item) => item["@type"] === "SoftwareSourceCode");
    assert.equal(website.url, productionUrl);
    assert.equal(software.url, productionUrl);
    assert.equal(website.about["@id"], software["@id"]);
    assert.equal(software.codeRepository, "https://github.com/AatirNadim/getMe");
    assert.equal(software.programmingLanguage, "Go");
    assert.match(software.license, /agpl-3\.0/);
    assert.equal(software.image, `${productionUrl}icon.png`);
  });

  test("all logos and browser, search, and home-screen icons use the canonical artwork", async () => {
    const links = [...head.matchAll(/<link\b[^>]*>/g)].map(([tag]) => attributes(tag));
    const icons = links.filter((tag) => ["icon", "apple-touch-icon"].includes(tag.rel));
    assert.deepEqual(icons.map((tag) => tag.href).sort(), ["/apple-touch-icon.png", "/favicon.ico", "/icon-192.png", "/icon-48.png"].sort());
    const manifest = await (await get("/manifest.webmanifest")).json();
    assert.equal(manifest.name, "getMe");
    assert.equal(manifest.start_url, "/");
    for (const icon of [...icons, ...manifest.icons.map((icon) => ({ href: icon.src }))]) {
      await get(icon.href);
    }
    const imgs = [...html.matchAll(/<img\b[^>]*>/g)].map(([tag]) => attributes(tag));
    assert.equal(imgs.length, 3, "header, hero, and footer must share the logo");
    for (const img of imgs) {
      const url = new URL(img.src, baseUrl);
      assert.equal(url.searchParams.get("url") ?? url.pathname, "/icon.png");
    }
    for (const [name, size] of [["icon-48.png", 48], ["icon-192.png", 192], ["icon-512.png", 512], ["apple-touch-icon.png", 180]]) {
      const png = Buffer.from(await (await get(`/${name}`)).arrayBuffer());
      assert.equal(png.readUInt32BE(16), size);
      assert.equal(png.readUInt32BE(20), size);
    }
    const served = Buffer.from(await (await get("/icon.png")).arrayBuffer());
    assert.deepEqual(served, await readFile("public/icon.png"), "no conflicting app icon route");
    assert.equal(served.subarray(1, 4).toString(), "PNG");
  });

  test("missing pages return a real 404 and are not indexable", async () => {
    const response = await fetch(`${baseUrl}/not-a-real-page`);
    assert.equal(response.status, 404);
    assert.match(await response.text(), /name="robots" content="noindex"/);
  });

});
