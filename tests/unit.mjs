import { makeFilter, FILTERS } from "../docs/filters.js";
import { detect, stateEvents } from "../docs/detect.js";
import { trial, truthEvents, NOISE, TH, OPEN, CLOSED } from "../docs/signal.js";
import * as E from "../docs/eval.js";
let failed = 0;
const ok = (c, n) => { if (!c) { failed++; console.error("FAIL " + n); } };
const throws = (f, n) => { try { f(); ok(false, n); } catch { ok(true, n); } };
const run = (spec, xs) => { const f = makeFilter(spec); return xs.map(f); };
const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;

// filters
ok(run({ kind: "raw" }, [1, 2, 3]).join() === "1,2,3", "raw passes through");
ok(run({ kind: "ema", alpha: 0.5 }, [0, 1, 1]).join() === "0,0.5,0.75", "ema values");
ok(run({ kind: "mean", n: 3 }, [3, 6, 9, 12]).join() === "3,4.5,6,9", "mean window");
ok(run({ kind: "median", n: 3 }, [1, 9, 2, 8]).join() === "1,9,2,8", "median of a growing window");
ok(run({ kind: "median", n: 3 }, [5, 5, 100, 5, 5]).join() === "5,5,5,5,5", "median removes a one-frame spike");
ok(near(run({ kind: "euro", minCutoff: 1, beta: 5 }, new Array(200).fill(0.1)).at(-1), 0.1), "euro holds a constant");
{ const y = run({ kind: "euro", minCutoff: 1, beta: 0 }, [0, ...new Array(60).fill(1)]); ok(y.at(-1) > 0.95 && y[5] < 0.7, "euro converges to a step, gradually"); }
{ const slow = run({ kind: "euro", minCutoff: 0.5, beta: 0 }, [0, ...new Array(10).fill(1)]), fast = run({ kind: "euro", minCutoff: 0.5, beta: 50 }, [0, ...new Array(10).fill(1)]); ok(fast[3] > slow[3], "beta makes euro follow a fast step sooner"); }
throws(() => makeFilter({ kind: "nope" }), "unknown filter rejected");
{ const a = makeFilter({ kind: "ema", alpha: 0.5 }), b = makeFilter({ kind: "ema", alpha: 0.5 }); a(1); a(0); ok(b(5) === 5, "filter instances do not share state"); }
ok(Object.keys(FILTERS).length === 5, "five filter kinds");

// detectors
const D = (k, xs, d) => detect(k, xs, d).map((s) => (s ? 1 : 0)).join("");
ok(D("threshold", [0.1, 0.06, 0.07, 0.064]) === "0101", "threshold at 0.065");
ok(D("hysteresis", [0.1, 0.06, 0.049, 0.06, 0.07, 0.079, 0.081, 0.06]) === "00111100", "hysteresis holds between 0.05 and 0.08");
ok(D("dwell", [0.04, 0.04, 0.04, 0.04]) === "0011", "dwell closes on the third frame");
ok(D("dwell", [0.04, 0.04, 0.1, 0.04, 0.04, 0.1]) === "000000", "dwell resets on an interruption");
ok(D("dwell", [0.04, 0.04, 0.04, 0.1, 0.1, 0.1]) === "001110", "dwell opens on the third frame beyond the far threshold");
ok(D("dwell", [0.04, 0.04, 0.04], 2) === "011", "dwell honours its frame count");
throws(() => detect("nope", [1]), "unknown detector rejected");
ok(stateEvents([false, true, true, false]).map((e) => e.kind + e.t).join() === "close1,open3", "stateEvents");

// signal and truth
{ const a = trial(3, "mid"), b = trial(3, "mid"), c = trial(4, "mid"); ok(JSON.stringify(a) === JSON.stringify(b), "trial is deterministic"); ok(JSON.stringify(a.obs) !== JSON.stringify(c.obs), "seeds differ"); ok(a.truth.length === a.obs.length, "truth and obs aligned"); }
throws(() => trial(1, "nope"), "unknown noise rejected");
{ const t = trial(1, "low"); ok(Math.max(...t.truth) <= OPEN + 1e-12 && Math.min(...t.truth) >= CLOSED - 1e-12, "truth stays between open and closed"); const ev = truthEvents(t.truth); ok(ev.length === 12 && ev.every((e, i) => e.kind === (i % 2 ? "open" : "close")), "six pinches give twelve alternating true events"); }
ok(trial(1, "high").obs.some((v, i, a) => i && v !== a[i - 1]), "noise changes the stream");
ok(NOISE.high.sigma > NOISE.mid.sigma && NOISE.mid.sigma > NOISE.low.sigma && NOISE.shaky.wobble > 0, "noise levels ordered");
ok(TH.close < TH.single && TH.single < TH.open, "thresholds ordered");

// scoring, with negative controls
{ const te = [{ t: 10, kind: "close" }, { t: 30, kind: "open" }];
  let s = E.score(te, [{ t: 12, kind: "close" }, { t: 33, kind: "open" }]); ok(s.spurious === 0 && s.missed === 0 && s.lat.join() === "2,3", "perfect match with lags");
  s = E.score(te, []); ok(s.missed === 2 && s.spurious === 0, "missed events counted");
  s = E.score(te, [{ t: 12, kind: "close" }, { t: 13, kind: "open" }, { t: 14, kind: "close" }, { t: 31, kind: "open" }]); ok(s.spurious === 2 && s.missed === 0, "extra events are spurious");
  s = E.score(te, [{ t: 40, kind: "close" }, { t: 31, kind: "open" }]); ok(s.missed === 1 && s.spurious === 1, "outside the window does not match");
  s = E.score(te, [{ t: 4, kind: "close" }, { t: 31, kind: "open" }]); ok(s.missed === 1, "window starts 5 frames early");
  s = E.score(te, [{ t: 5, kind: "close" }, { t: 31, kind: "open" }]); ok(s.missed === 0 && s.lat[0] === -5, "5 frames early matches");
  s = E.score(te, [{ t: 35, kind: "close" }, { t: 36, kind: "close" }]); ok(s.missed === 2 && s.spurious === 2, "kinds must match");
  s = E.score([{ t: 10, kind: "close" }], [{ t: 11, kind: "close" }, { t: 12, kind: "close" }]); ok(s.spurious === 1 && s.missed === 0, "a detector event matches only once"); }

{ const s = E.score([{ t: 10, kind: "close" }, { t: 12, kind: "close" }], [{ t: 11, kind: "close" }]); ok(s.missed === 1 && s.lat.length === 1, "one detector event cannot match two true events"); }
ok(E.bar(0) === "▁" && E.bar(0.1) === "▅" && E.bar(0.2) === "█" && E.bar(0.5) === "█" && E.bar(-1) === "▁" && E.bar(0.04) === "▂", "bar scale is 0 to 0.2 hand sizes in eight steps");
{ const v = E.view("mid", "ema 0.5", "dwell", 2), rows = E.traceText("mid", "ema 0.5", "dwell", 2).split("\n"); ok(rows.find((l) => l.startsWith("camera")).slice(10) === v.obs.map(E.bar).join("") && rows.find((l) => l.startsWith("truth")).slice(10) === v.truth.map(E.bar).join("") && rows.find((l) => l.startsWith("filtered")).slice(10) === v.filt.map(E.bar).join(""), "each trace row shows its own series"); }
// evaluation
{ const r = E.run({ kind: "raw" }, "threshold", "low", 5); ok(r.truth === 60, "five recordings give sixty true events");
  ok(E.run({ kind: "raw" }, "threshold", "high", 20).perEvent > E.run({ kind: "raw" }, "threshold", "low", 20).perEvent, "more noise, more flicker");
  ok(E.run({ kind: "ema", alpha: 0.2 }, "hysteresis", "mid", 20).latMs > E.run({ kind: "raw" }, "hysteresis", "mid", 20).latMs, "heavy smoothing adds lag");
  ok(E.run({ kind: "raw" }, "hysteresis", "high", 20).perEvent < E.run({ kind: "raw" }, "threshold", "high", 20).perEvent, "hysteresis cuts flicker"); }
{ // cache keys: every parameter is part of the key
  const a = E.cached({ kind: "euro", minCutoff: 1, beta: 0 }, "hysteresis", "high", 10, 0), b = E.cached({ kind: "euro", minCutoff: 1, beta: 20 }, "hysteresis", "high", 10, 0), c = E.cached({ kind: "euro", minCutoff: 1, beta: 0 }, "hysteresis", "high", 10, 500), d = E.cached({ kind: "euro", minCutoff: 1, beta: 0 }, "hysteresis", "high", 11, 0), e = E.cached({ kind: "euro", minCutoff: 1, beta: 0 }, "dwell", "high", 10, 0), f = E.cached({ kind: "euro", minCutoff: 1, beta: 0 }, "hysteresis", "mid", 10, 0);
  ok(a !== b && a !== c && a !== d && a !== e && a !== f, "cache distinguishes spec, offset, seeds, detector and profile"); }
ok(E.filterTable("threshold", ["low"], 5).length === E.LINEUP.length, "filter table has a row per filter");
throws(() => E.view("mid", "nope", "dwell", 1), "view rejects unknown filter");
throws(() => E.view("mid", "raw", "nope", 1), "view rejects unknown detector");
throws(() => E.view("nope", "raw", "dwell", 1), "view rejects unknown noise");
{ const t = E.traceText("mid", "raw", "dwell", 1).split("\n"); ok(t.some((l) => l.startsWith("truth")) && t.some((l) => l.startsWith("state")), "trace has truth and state rows"); const n = E.view("mid", "raw", "dwell", 1).n; ok(t.find((l) => l.startsWith("camera")).length === 10 + n, "trace row is one column per frame"); }
ok(E.tuneEuro()[0].cost <= E.tuneEuro().at(-1).cost, "tuning sorted best first");
ok(E.LINEUP.find((s) => s.kind === "euro").minCutoff === E.tuneEuro()[0].minCutoff && E.LINEUP.find((s) => s.kind === "euro").beta === E.tuneEuro()[0].beta, "the euro setting in use is the best tuned row");
console.log(failed ? `unit: ${failed} FAILURES` : "unit: all pass");
process.exit(failed ? 1 : 0);
