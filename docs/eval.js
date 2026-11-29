import { FPS, NOISE, trial, truthEvents } from "./signal.js";
import { makeFilter } from "./filters.js";
import { detect, stateEvents } from "./detect.js";

export const CFG = { devSeeds: 200, heldSeeds: 300, heldOffset: 1000, window: [-5, 20], pinches: 6 };
// the filter lineup. euro settings were chosen on the dev seeds (see tuneEuro) and are fixed here.
export const LINEUP = [
  { name: "raw", kind: "raw" },
  { name: "mean 3", kind: "mean", n: 3 },
  { name: "mean 9", kind: "mean", n: 9 },
  { name: "median 5", kind: "median", n: 5 },
  { name: "ema 0.5", kind: "ema", alpha: 0.5 },
  { name: "ema 0.2", kind: "ema", alpha: 0.2 },
  { name: "euro", kind: "euro", minCutoff: 0.6, beta: 5 },
];

// match each truth event to the first unused detector event of the same kind inside the window
export function score(truthEv, detEv, win = CFG.window) {
  const used = new Set(), lat = []; let missed = 0;
  for (const te of truthEv) {
    let hit = -1;
    for (let i = 0; i < detEv.length; i++) if (!used.has(i) && detEv[i].kind === te.kind && detEv[i].t - te.t >= win[0] && detEv[i].t - te.t <= win[1]) { hit = i; break; }
    if (hit < 0) missed++; else { used.add(hit); lat.push(detEv[hit].t - te.t); }
  }
  return { truth: truthEv.length, spurious: detEv.length - used.size, missed, lat };
}

export function run(spec, det, profile, seeds, offset = 0) {
  let truth = 0, spurious = 0, missed = 0; const lat = [];
  for (let s = 1; s <= seeds; s++) {
    const tr = trial(s + offset, profile, CFG.pinches), f = makeFilter(spec);
    const sc = score(truthEvents(tr.truth), stateEvents(detect(det, tr.obs.map(f))));
    truth += sc.truth; spurious += sc.spurious; missed += sc.missed; lat.push(...sc.lat);
  }
  lat.sort((a, b) => a - b);
  const mean = lat.length ? lat.reduce((a, b) => a + b, 0) / lat.length : NaN;
  return { truth, spurious, missed, perEvent: spurious / truth, missedPct: (100 * missed) / truth, latMs: (1000 * mean) / FPS, p95Ms: lat.length ? (1000 * lat[Math.floor(lat.length * 0.95)]) / FPS : NaN };
}
const r1 = (x) => (Number.isNaN(x) ? "n/a" : Math.round(x * 10) / 10);
const r2 = (x) => Math.round(x * 100) / 100;
const memo = new Map();
export function cached(spec, det, profile, seeds, offset) {
  const k = JSON.stringify([spec, det, profile, seeds, offset, CFG.window, CFG.pinches]);
  if (!memo.has(k)) memo.set(k, run(spec, det, profile, seeds, offset));
  return memo.get(k);
}
const row = (spec, det, profile, seeds, offset) => { const x = cached(spec, det, profile, seeds, offset); return [x.perEvent, x.missedPct, x.latMs, x.p95Ms]; };

// 1. filters x noise, hysteresis detector, dev seeds
export function filterTable(det = "hysteresis", profiles = ["low", "mid", "high"], seeds = CFG.devSeeds, offset = 0) {
  const out = [];
  for (const p of profiles) for (const s of LINEUP) { const [a, b, c, d] = row(s, det, p, seeds, offset); out.push([p, s.name, r2(a), r1(b), r1(c), r1(d)]); }
  return out;
}
// 2. detectors x filters at mid noise
export function detectorTable(seeds = CFG.devSeeds, offset = 0) {
  const out = [];
  for (const s of [LINEUP[0], LINEUP[4], LINEUP[6]]) for (const d of ["threshold", "hysteresis", "dwell"]) { const [a, b, c] = row(s, d, "mid", seeds, offset); out.push([s.name, d, r2(a), r1(b), r1(c)]); }
  return out;
}
// 3. held-out: fresh seeds and a noise profile never used to choose anything
export function heldTable() {
  const out = [];
  for (const [p, off] of [["mid", CFG.heldOffset], ["shaky", CFG.heldOffset]]) for (const s of LINEUP) { const [a, b, c, d] = row(s, "hysteresis", p, CFG.heldSeeds, off); out.push([p === "mid" ? "mid, new seeds" : "shaky, new seeds", s.name, r2(a), r1(b), r1(c), r1(d)]); }
  return out;
}
// the grid the euro setting was picked from: spurious per event + 0.03 per frame of mean latency, summed over dev noise levels
export const GRID = { minCutoff: [0.3, 0.6, 1, 2], beta: [0, 1, 5, 20] };
export function tuneEuro() {
  const out = [];
  for (const minCutoff of GRID.minCutoff) for (const beta of GRID.beta) {
    let cost = 0, sp = 0, lt = 0;
    for (const p of ["low", "mid", "high"]) { const x = cached({ kind: "euro", minCutoff, beta }, "hysteresis", p, CFG.devSeeds, 0); sp += x.perEvent; lt += x.latMs; cost += x.perEvent + 0.03 * ((x.latMs * FPS) / 1000); }
    out.push({ minCutoff, beta, cost: r2(cost), spurious: r2(sp / 3), latMs: r1(lt / 3) });
  }
  return out.sort((a, b) => a.cost - b.cost);
}
export const NOISES = Object.keys(NOISE);
export function view(profile, filterName, det, seed) {
  const spec = LINEUP.find((s) => s.name === filterName);
  if (!spec || !NOISE[profile] || !DETECTOR_NAMES.includes(det)) throw new Error("bad view");
  const tr = trial(seed, profile, 3), f = makeFilter(spec), filt = tr.obs.map(f), st = detect(det, filt), te = truthEvents(tr.truth), de = stateEvents(st), sc = score(te, de);
  return { n: tr.truth.length, truth: tr.truth, obs: tr.obs, filt, states: st, truthEv: te, detEv: de, score: sc };
}

// text trace for the playground: bars scaled 0..0.2 hand sizes, one column per frame
const BARS = "▁▂▃▄▅▆▇█";
export const bar = (v) => BARS[Math.max(0, Math.min(7, Math.floor((v / 0.2) * 8)))];
export function traceText(profile, filterName, det, seed) {
  const v = view(profile, filterName, det, seed), line = (label, a) => label.padEnd(10) + a.join("");
  const ev = (list) => { const a = new Array(v.n).fill(" "); for (const e of list) a[e.t] = e.kind === "close" ? "v" : "^"; return a; };
  const sc = v.score;
  return [
    `${v.n} frames at ${FPS} per second. Bars are thumb to index distance, low is a pinch. v = close event, ^ = open event.`, "",
    line("truth", v.truth.map(bar)), line("camera", v.obs.map(bar)), line("filtered", v.filt.map(bar)), "",
    line("true event", ev(v.truthEv)), line("detected", ev(v.detEv)), line("state", v.states.map((s) => (s ? "█" : "·"))), "",
    `true events ${sc.truth}, detected ${v.detEv.length}, spurious ${sc.spurious}, missed ${sc.missed}, latency per match in ms: ${sc.lat.map((l) => Math.round((1000 * l) / FPS)).join(", ") || "none"}`,
  ].join("\n");
}
export const DETECTOR_NAMES = ["threshold", "hysteresis", "dwell"];
export const SEEDS = [1, 2, 3, 4, 5];
