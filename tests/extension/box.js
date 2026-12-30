/* The test box: the real extension in a throwaway Chromium.
 *
 * - A fresh, empty browser profile for every run, deleted afterwards. Nothing of the person's own Chrome is used.
 * - The browser cannot reach the internet: every host name but 127.0.0.1 fails to resolve.
 * - The site is served from this checkout on 127.0.0.1, on a free port, for the length of the run.
 *
 * One thing differs from the packed extension. In Chrome, the click on the extension's icon is what lets
 * it read the tab ("activeTab"), and no test tool can click that icon. So the box loads a copy whose
 * manifest may also read http://127.0.0.1/*, and tells the panel which tab was "clicked" with the same
 * message background.js sends. The panel is opened as a tab instead of at the side. Everything else
 * (panel.js, core.js, storage) is the shipped code.
 */
"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const { chromium } = require("playwright");

const SITE = path.resolve(__dirname, "../../master-compass");
const FIXTURES = path.join(__dirname, "fixtures");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml" };

function serve() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    const fixture = url.pathname.startsWith("/__fixtures/");
    const root = fixture ? FIXTURES : SITE;
    let rel = decodeURIComponent(fixture ? url.pathname.slice("/__fixtures/".length) : url.pathname.slice(1)) || "index.html";
    const file = path.resolve(root, rel);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404).end("not found"); return; }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok(server)));
}

async function open({ headless = true, video = "" } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mc-box-"));
  const ext = path.join(tmp, "extension");
  fs.cpSync(path.join(SITE, "extension"), ext, { recursive: true });
  const manifest = JSON.parse(fs.readFileSync(path.join(ext, "manifest.json"), "utf8"));
  manifest.host_permissions = [...manifest.host_permissions, "http://127.0.0.1/*"]; // see the note at the top
  fs.writeFileSync(path.join(ext, "manifest.json"), JSON.stringify(manifest, null, 2));

  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}`;
  const context = await chromium.launchPersistentContext(path.join(tmp, "profile"), {
    channel: "chromium", headless, locale: "en-US", viewport: { width: 1100, height: 800 },
    ...(video ? { recordVideo: { dir: video, size: { width: 1100, height: 800 } } } : {}),
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"],
  });
  const worker = context.serviceWorkers()[0] || await context.waitForEvent("serviceworker");
  const id = new URL(worker.url()).host;
  const page = context.pages()[0] || await context.newPage();
  const panel = await context.newPage();
  await panel.goto(`chrome-extension://${id}/panel.html`);
  await panel.waitForSelector('[data-action="import"]');

  /** What the click on the extension's icon does: this tab is the one the panel may read. */
  async function grant() {
    await worker.evaluate(async (origin) => {
      const tab = (await chrome.tabs.query({})).find((t) => (t.url || "").startsWith(origin));
      await chrome.runtime.sendMessage({ type: "granted", tabId: tab.id });
    }, base);
  }
  /** Opens a page in the tab and waits until the panel has listed its fields (`label` is one of them). */
  async function look(url, label) {
    await page.goto(base + url);
    await grant();
    const seen = () => panel.waitForFunction((l) => [...document.querySelectorAll(".rows .row")].some((r) => r.textContent.includes(l)), label, { timeout: 4000 });
    try { await seen(); } catch (e) { await panel.click('[data-action="look"]'); await seen(); } // "look again by itself" may be off
    await panel.waitForFunction(() => !document.querySelector('[data-action="look"]').disabled);
  }
  /** Presses "Fill N fields" and waits for the result. Returns how many rows the panel reports as filled. */
  async function fill() {
    await panel.click('[data-action="fill"]');
    await panel.waitForSelector(".row.is-done");
    await panel.waitForFunction(() => !document.querySelector('[data-action="look"]').disabled);
    return panel.locator(".row.is-done").count();
  }
  async function close() {
    await context.close();
    await new Promise((ok) => server.close(ok));
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  return { base, context, page, panel, worker, grant, look, fill, close };
}

module.exports = { open };
