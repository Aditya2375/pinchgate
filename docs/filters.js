// Stream filters. Each factory returns a function that takes one sample and returns the filtered value.
export const FILTERS = {
  raw: () => (x) => x,
  ema: ({ alpha }) => { let y = null; return (x) => (y = y === null ? x : alpha * x + (1 - alpha) * y); },
  mean: ({ n }) => { const w = []; return (x) => { w.push(x); if (w.length > n) w.shift(); return w.reduce((a, b) => a + b, 0) / w.length; }; },
  median: ({ n }) => { const w = []; return (x) => { w.push(x); if (w.length > n) w.shift(); const s = [...w].sort((a, b) => a - b); return s[s.length >> 1]; }; },
  // One Euro filter (Casiez, Roussel, Vogel 2012): a low-pass whose cutoff rises with speed.
  euro: ({ minCutoff, beta, dCutoff = 1, fps = 30 }) => {
    const a = (c) => { const tau = 1 / (2 * Math.PI * c), te = 1 / fps; return 1 / (1 + tau / te); };
    let x0 = null, dx0 = 0, y0 = 0;
    return (x) => {
      if (x0 === null) { x0 = x; y0 = x; return x; }
      const dx = (x - x0) * fps; dx0 = dx0 + a(dCutoff) * (dx - dx0);
      const c = minCutoff + beta * Math.abs(dx0); y0 = y0 + a(c) * (x - y0); x0 = x; return y0;
    };
  },
};
export function makeFilter(spec) {
  const f = FILTERS[spec.kind];
  if (!f) throw new Error("unknown filter " + spec.kind);
  return f(spec);
}
