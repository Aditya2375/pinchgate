// locks every documented number: the five tables and the claims the README and Results tab make about them.
import { readFileSync } from "node:fs";
import * as E from "../docs/eval.js";
const exp = JSON.parse(readFileSync(new URL("./expected.json", import.meta.url), "utf8"));
let failed = 0;
const ok = (c, n) => { if (!c) { failed++; console.error("FAIL " + n); } };
const same = (a, b, n) => ok(JSON.stringify(a) === JSON.stringify(b), n);
same(E.CFG, exp.cfg, "config");
same(E.filterTable("threshold"), exp.thr, "table 1 (threshold) locked");
same(E.filterTable("hysteresis"), exp.hyst, "table 2 (hysteresis) locked");
same(E.detectorTable(), exp.det, "table 3 (detectors) locked");
same(E.heldTable(), exp.held, "table 4 (held out) locked");
same(E.tuneEuro(), exp.tune, "table 5 (euro tuning) locked");
const find = (t, p, f) => t.find((r) => r[0] === p && r[1] === f);
const col = { flicker: 2, missed: 3, lag: 4, worst: 5 };
// claims
ok(find(exp.thr, "mid", "raw")[col.flicker] > 0.5 && find(exp.thr, "high", "raw")[col.flicker] > 5, "README: raw single threshold flickers (0.64 per event at mid, 5.18 at high)");
ok(find(exp.hyst, "mid", "raw")[col.flicker] < find(exp.thr, "mid", "raw")[col.flicker] / 4, "README: hysteresis alone cuts mid flicker by over 4x");
ok(find(exp.hyst, "high", "raw")[col.flicker] > 2, "README: hysteresis alone still flickers at high noise (2.57)");
ok(exp.hyst.filter((r) => r[0] === "high" && r[1] !== "raw").every((r) => r[col.flicker] < find(exp.hyst, "high", "raw")[col.flicker]), "README: every filter beats raw under hysteresis at high noise");
ok(find(exp.hyst, "high", "euro")[col.missed] > 0 && find(exp.hyst, "high", "median 5")[col.missed] > 0, "README: euro and median miss some pinches at high noise");
ok(exp.det.find((r) => r[0] === "raw" && r[1] === "dwell")[2] === 0 && exp.det.find((r) => r[0] === "raw" && r[1] === "dwell")[4] > exp.det.find((r) => r[0] === "raw" && r[1] === "hysteresis")[4], "README: dwell on raw removes flicker at mid noise and lags more than hysteresis");
ok(exp.held.filter((r) => r[0].startsWith("shaky") && r[1] === "euro")[0][col.flicker] === 0, "README: euro on the held-out shaky profile has no flicker");
ok(exp.held.filter((r) => r[0].startsWith("shaky") && r[1] === "raw")[0][col.flicker] > 0, "README: raw on the held-out shaky profile does flicker");
ok(exp.tune[0].minCutoff === 0.6 && exp.tune[0].beta === 5, "README: tuned euro setting is min cutoff 0.6, beta 5");
console.log(failed ? `parity: ${failed} FAILURES` : "parity: all locks hold");
process.exit(failed ? 1 : 0);
