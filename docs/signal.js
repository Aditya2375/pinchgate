// Synthetic pinch signal: the thumb-to-index distance of one hand, in units of hand size, at 30 frames per second.
// There is no camera and no MediaPipe here. The truth is a schedule of pinches with smooth transitions; the observed
// stream is the truth plus noise, dropouts and spikes, which is a stand-in for per-frame landmark jitter.
import { rng } from "./rng.js";

export const FPS = 30, OPEN = 0.14, CLOSED = 0.02;
export const TH = { single: 0.065, close: 0.05, open: 0.08 };
export const NOISE = {
  low: { sigma: 0.006, drop: 0.01, spike: 0.002, wobble: 0 },
  mid: { sigma: 0.02, drop: 0.02, spike: 0.01, wobble: 0 },
  high: { sigma: 0.04, drop: 0.03, spike: 0.02, wobble: 0 },
  // held-out profile: slow hand tremor on top of mid noise. Never used to choose a setting.
  shaky: { sigma: 0.02, drop: 0.02, spike: 0.01, wobble: 0.02 },
};
const smooth = (x) => x * x * (3 - 2 * x);
const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

export function trial(seed, profile, pinches = 6) {
  const r = rng(seed * 7919 + 13), n = NOISE[profile];
  if (!n) throw new Error("unknown noise profile " + profile);
  const truth = [];
  const hold = (len, v) => { for (let i = 0; i < len; i++) truth.push(v); };
  const move = (len, a, b) => { for (let i = 1; i <= len; i++) truth.push(a + (b - a) * smooth(i / len)); };
  hold(20 + Math.floor(r() * 20), OPEN);
  for (let p = 0; p < pinches; p++) {
    move(4 + Math.floor(r() * 5), OPEN, CLOSED);
    hold(15 + Math.floor(r() * 26), CLOSED);
    move(4 + Math.floor(r() * 5), CLOSED, OPEN);
    hold(25 + Math.floor(r() * 36), OPEN);
  }
  const obs = [], ph = r() * 6.283;
  let held = 0, last = truth[0];
  for (let t = 0; t < truth.length; t++) {
    let v = truth[t] + gauss(r) * n.sigma + n.wobble * Math.sin(2 * Math.PI * 3 * (t / FPS) + ph);
    if (r() < n.spike) v += (r() < 0.5 ? -1 : 1) * 0.05;
    if (held > 0) { v = last; held--; } else if (r() < n.drop) { held = Math.floor(r() * 3); v = last; }
    last = v; obs.push(v);
  }
  return { truth, obs, pinches };
}

// truth events: the noiseless distance crossing the single threshold. This is a neutral convention; a detector with
// hysteresis fires later than it by design, and the raw single-threshold detector fires near it.
export function truthEvents(truth) {
  const ev = []; let closed = false;
  for (let t = 0; t < truth.length; t++) {
    const c = truth[t] < TH.single;
    if (c !== closed) { closed = c; ev.push({ t, kind: c ? "close" : "open" }); }
  }
  return ev;
}
