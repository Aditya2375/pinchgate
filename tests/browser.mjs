import * as E from "../docs/eval.js";
// browser end-to-end: serve docs/, drive the real page, assert the engine runs in-browser
// and the interactive flows work. needs @playwright/test.
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { join, extname } from "node:path";
import { chromium } from "@playwright/test";

const root = new URL("..", import.meta.url).pathname;
const docs = join(root, "docs");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml" };
const server = createServer((req, res) => {
  const path = join(docs, req.url === "/" ? "index.html" : decodeURIComponent(req.url.split("?")[0]));
  let body;
  try { body = readFileSync(path); } catch { res.writeHead(404); res.end("nope"); return; }
  res.writeHead(200, { "content-type": MIME[extname(path)] || "application/octet-stream" });
  res.end(body);
});
await new Promise((r) => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}/`;

let failed = 0;
function ok(cond, name) { if (cond) console.log("ok - " + name); else { failed++; console.error("FAIL " + name); } }

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(base);
  await page.waitForSelector("#trace");
  const TR = () => page.textContent("#trace");
  const chips = () => page.$$eval("#status .chip", (e) => e.map((x) => x.textContent));
  ok(errors.length === 0, "page loads with no JS errors" + (errors.length ? ": " + errors[0] : ""));
  ok(!/null|undefined|NaN/.test((await TR()) + (await chips()).join(" ")), "no stray null or undefined on the playground");

  const sel = async (n, f, d, sd) => { await page.selectOption("#n-select", n); await page.selectOption("#f-select", f); await page.selectOption("#d-select", d); await page.selectOption("#s-select", String(sd)); };
  const check = async (n, f, d, sd) => {
    await sel(n, f, d, sd);
    const v = E.view(n, f, d, sd), sc = v.score, name = `${n} ${f} ${d} #${sd}`;
    ok((await TR()) === E.traceText(n, f, d, sd), `${name}: replay text equals Node`);
    ok(JSON.stringify(await chips()) === JSON.stringify([`true events ${sc.truth}`, `spurious ${sc.spurious}`, `missed ${sc.missed}`]), `${name}: chips equal Node`);
  };
  for (const n of E.NOISES) for (const f of E.LINEUP) for (const d of E.DETECTOR_NAMES) await check(n, f.name, d, 1);
  for (const sd of E.SEEDS) await check("high", "euro", "hysteresis", sd);
  ok((await page.$$eval("#trace *", (e) => e.length)) === 0, "the replay has no child elements (all text)");
  await sel("high", "raw", "threshold", 1); ok((await chips())[1] !== "spurious 0", "raw threshold at high noise flickers");
  await sel("high", "euro", "dwell", 1); ok((await chips())[1] === "spurious 0", "euro with dwell is steady at high noise on recording 1");

  await page.click('[data-tab="results"]');
  await page.waitForSelector("#results-grid table", { timeout: 60000 });
  ok((await page.$$eval("#results-grid table", (t) => t.length)) === 5, "results lists five tables");
  ok(!/null|undefined|NaN/.test(await page.textContent("#results-grid")), "results contain no null, undefined or NaN");
  const rows = await page.$$eval("#results-grid table", (t) => t.map((x) => [...x.querySelectorAll("tbody tr")].map((r) => [...r.children].map((c) => c.textContent))));
  [E.filterTable("threshold"), E.filterTable("hysteresis"), E.detectorTable(), E.heldTable(), E.tuneEuro().map((x) => [x.minCutoff, x.beta, x.cost, x.spurious, x.latMs])].forEach((t, i) => {
    const want = t.map((r) => r.map(String));
    ok(JSON.stringify(rows[i]) === JSON.stringify(want), `table ${i + 1} equals Node (all ${want.length} rows)`);
  });

  const d = await browser.newPage();
  await d.goto(base + "#play/high/ema%200.2/dwell/3"); await d.waitForSelector("#trace");
  const vals = await d.evaluate(() => ["n", "f", "d", "s"].map((k) => document.querySelector(`#${k}-select`).value));
  ok(JSON.stringify(vals) === JSON.stringify(["high", "ema 0.2", "dwell", "3"]), "deep link selects all controls: " + vals);
  await d.close();
  const f = await browser.newPage();
  await f.goto(base + "#play/zzz/nope/%E0%A4%A/9"); await f.waitForSelector("#trace");
  const fv = await f.evaluate(() => ["n", "f", "d", "s"].map((k) => document.querySelector(`#${k}-select`).value));
  ok(JSON.stringify(fv) === JSON.stringify(["mid", "euro", "hysteresis", "1"]) && !/zzz/.test(await f.textContent("#trace")), "unknown deep-link values fall back to defaults: " + fv);
  await f.close();

  const TAB_SEL = { "#results": "#results-grid table", "#method": "#tab-method dl", "#play": "#trace", "#play/high/ema%200.2/dwell/3": "#trace" };
  for (const [hash, tab] of [["#results", "results"], ["#method", "method"], ["#play/high/ema%200.2/dwell/3", "play"]]) {
    const c = await browser.newPage(); const errs = []; c.on("pageerror", (e) => errs.push(String(e)));
    await c.goto(base + hash); await c.waitForSelector(TAB_SEL[hash], { timeout: 60000 });
    const on = await c.$eval("nav .tab.on", (e) => e.dataset.tab), vis = await c.$$eval(".panel", (p) => p.filter((x) => !x.classList.contains("hidden")).map((x) => x.id));
    ok(on === tab && JSON.stringify(vis) === JSON.stringify(["tab-" + tab]) && errs.length === 0, `cold load of ${hash} shows only the ${tab} tab: ${on} ${vis}`);
    if (tab === "results") ok((await c.$$eval("#results-grid table", (t) => t.length)) === 5, "cold #results builds five tables");
    await c.close();
  }

  for (const width of [1100, 390, 320]) for (const hash of Object.keys(TAB_SEL)) {
    const c = await browser.newPage({ viewport: { width, height: 800 } });
    await c.goto(base + hash); await c.waitForSelector(TAB_SEL[hash], { timeout: 60000 }); await c.waitForTimeout(200);
    const r = await c.evaluate(() => { const hd = document.querySelector("header").getBoundingClientRect().bottom, lede = document.querySelector(".panel:not(.hidden)").firstElementChild.getBoundingClientRect(); return { y: Math.round(scrollY), hd: Math.round(hd), top: Math.round(lede.top), bottom: Math.round(lede.bottom) }; });
    ok(r.y === 0 && r.top >= r.hd - 1, `cold ${hash} at ${width}px starts at the top, first paragraph below the header: ${JSON.stringify(r)}`);
    await c.close();
  }

  for (const width of [390, 320]) {
    const m = await browser.newPage({ viewport: { width, height: 800 } });
    for (const tab of ["play", "results", "method"]) {
      await m.goto(base + "#" + tab); await m.waitForSelector("#tab-" + tab + ":not(.hidden)");
      if (tab === "results") await m.waitForSelector("#results-grid table", { timeout: 60000 });
      if (tab === "play") { await m.selectOption("#f-select", "ema 0.2"); await m.selectOption("#d-select", "dwell"); }
      const r = await m.evaluate((w) => {
        const out = [...document.querySelectorAll("body *")].filter((e) => !e.closest("pre, .table-scroll, svg") && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().right > w + 0.5).map((e) => e.tagName + "." + e.className + " " + Math.round(e.getBoundingClientRect().right));
        const tables = [...document.querySelectorAll("table")].filter((t) => t.offsetParent !== null && !t.closest(".table-scroll") && t.getBoundingClientRect().right > w + 0.5).length;
        return { out: out.slice(0, 3), tables, doc: document.documentElement.scrollWidth - document.documentElement.clientWidth };
      }, width);
      ok(r.out.length === 0 && r.doc <= 0 && r.tables === 0, `no overflow at ${width}px on #${tab}: ${JSON.stringify(r)}`);
    }
    await m.close();
  }
  await page.click('[data-tab="method"]');
  const meth = await page.textContent("#tab-method");
  ok(meth.includes("Inspired by MediaPipe (google-ai-edge/mediapipe, Apache-2.0)") && meth.includes("does not run, include or measure MediaPipe"), "method tab credits MediaPipe and its licence");
  ok(meth.includes("no camera or hardware") && meth.includes("picked on the dev seeds"), "method tab states the limits");
} finally {
  await browser.close();
  server.close();
}
console.log(failed ? `browser: ${failed} FAILURES` : "browser: all flows pass");
process.exit(failed ? 1 : 0);
