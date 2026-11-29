import * as E from "./eval.js";

const $ = (sel) => document.querySelector(sel);
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (k === "text") el.textContent = v; else el.setAttribute(k, v); }
  for (const kid of kids.flat(9)) if (kid !== null && kid !== undefined) el.append(kid);
  return el;
}
function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }
function into(sel, ...kids) { const el = $(sel); clear(el); el.append(...kids.flat(9).filter((k) => k !== null && k !== undefined)); return el; }

// ---------- playground ----------
const S = { n: "mid", f: "euro", d: "hysteresis", s: 1 };
const PICK = { n: E.NOISES, f: E.LINEUP.map((x) => x.name), d: E.DETECTOR_NAMES, s: E.SEEDS };
const IDS = { n: "#n-select", f: "#f-select", d: "#d-select", s: "#s-select" };
const LABEL = { n: (v) => `noise: ${v}`, f: (v) => `filter: ${v}`, d: (v) => `detector: ${v}`, s: (v) => `recording ${v}` };
const num = (k, v) => (k === "s" ? +v : v);
function initPlay() {
  for (const k of Object.keys(PICK)) {
    const el = $(IDS[k]);
    for (const v of PICK[k]) el.append(h("option", { value: String(v), text: LABEL[k](v) }));
    el.addEventListener("change", () => { S[k] = num(k, el.value); draw(); setHash(); });
  }
}
function draw() {
  for (const k of Object.keys(IDS)) $(IDS[k]).value = String(S[k]);
  const v = E.view(S.n, S.f, S.d, S.s), sc = v.score;
  into("#trace", document.createTextNode(E.traceText(S.n, S.f, S.d, S.s)));
  into("#status", ...[["true events", sc.truth], ["spurious", sc.spurious], ["missed", sc.missed]].map(([k, x]) => h("span", { class: "chip", text: `${k} ${x}` })));
}

// ---------- results ----------
function results() {
  const table = (title, head, rows, note) => [h("h2", { text: title }), h("div", { class: "table-scroll" }, h("table", {}, h("thead", {}, h("tr", {}, head.map((t) => h("th", { text: t })))), h("tbody", {}, rows.map((r) => h("tr", {}, r.map((c) => h("td", { text: String(c) }))))))), note ? h("p", { class: "fine", text: note }) : null];
  const H = ["Noise", "Filter", "Flicker per true event", "Missed %", "Mean lag (ms)", "Worst 5% lag (ms)"];
  const out = [];
  out.push(...table("1. Filters with a single threshold", H, E.filterTable("threshold"), `Dev seeds, ${E.CFG.devSeeds} recordings per row. Flicker is spurious detector events per true event. Negative lag means the detector fired before the noiseless crossing.`));
  out.push(...table("2. Filters with hysteresis", H, E.filterTable("hysteresis"), "Same recordings. Hysteresis alone removes most flicker at mid noise and costs about 20 ms of lag; at high noise it still flickers."));
  out.push(...table("3. Detectors at mid noise", ["Filter", "Detector", "Flicker per true event", "Missed %", "Mean lag (ms)"], E.detectorTable(), "Dwell removes flicker too, and costs the most lag."));
  out.push(...table("4. Held out: new seeds and a noise profile nobody tuned on", ["Profile", "Filter", "Flicker per true event", "Missed %", "Mean lag (ms)", "Worst 5% lag (ms)"], E.heldTable(), `Hysteresis detector, ${E.CFG.heldSeeds} recordings per row.`));
  out.push(...table("5. How the One Euro setting was chosen", ["Min cutoff", "Beta", "Cost", "Flicker per event", "Mean lag (ms)"], E.tuneEuro().map((x) => [x.minCutoff, x.beta, x.cost, x.spurious, x.latMs]), "Dev seeds, hysteresis detector, averaged over low, mid and high noise. Cost is flicker per event plus 0.03 per frame of mean lag. The top two rows tie at 0.25 after rounding; the first in grid order (0.6, 5) is the setting used in the tables."));
  into("#results-grid", out);
}

// ---------- routing: #play/<noise>/<filter>/<detector>/<recording> ----------
function setHash() { if (!location.hash || location.hash.startsWith("#play")) history.replaceState(null, "", `#play/${S.n}/${encodeURIComponent(S.f)}/${S.d}/${S.s}`); }
function parse(hash) {
  const [tab, ...p] = hash.slice(1).split("/");
  if (tab !== "play") return;
  ["n", "f", "d", "s"].forEach((k, i) => { let v = p[i]; if (v === undefined) return; try { v = decodeURIComponent(v); } catch { return; } if (PICK[k].map(String).includes(v)) S[k] = num(k, v); });
}
let built = false;
function route() {
  const name = ["play", "results", "method"].includes(location.hash.slice(1).split("/")[0]) ? location.hash.slice(1).split("/")[0] : "play";
  if (name === "play") { parse(location.hash); draw(); }
  if (name === "results" && !built) { built = true; results(); }
  for (const a of document.querySelectorAll("nav .tab")) a.classList.toggle("on", a.dataset.tab === name);
  for (const s of document.querySelectorAll(".panel")) s.classList.toggle("hidden", s.id !== `tab-${name}`);
}
initPlay();
route();
addEventListener("hashchange", route);
