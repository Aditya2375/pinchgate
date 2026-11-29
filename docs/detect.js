// Pinch detectors: state machines over the filtered distance. Return the closed/open state per frame.
import { TH } from "./signal.js";
export const DETECTORS = ["threshold", "hysteresis", "dwell"];
export function detect(kind, series, dwell = 3) {
  if (!DETECTORS.includes(kind)) throw new Error("unknown detector " + kind);
  const out = []; let closed = false, run = 0;
  for (const v of series) {
    if (kind === "threshold") closed = v < TH.single;
    else if (kind === "hysteresis") { if (!closed && v < TH.close) closed = true; else if (closed && v > TH.open) closed = false; }
    else { // dwell: switch only after `dwell` frames in a row beyond the far threshold
      const want = closed ? v > TH.open : v < TH.close;
      run = want ? run + 1 : 0;
      if (run >= dwell) { closed = !closed; run = 0; }
    }
    out.push(closed);
  }
  return out;
}
export function stateEvents(states) {
  const ev = []; let prev = false;
  states.forEach((s, t) => { if (s !== prev) ev.push({ t, kind: s ? "close" : "open" }); prev = s; });
  return ev;
}
