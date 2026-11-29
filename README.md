# Pinchgate

A hand tracker reports the distance between thumb tip and index tip a little differently on every frame. A pinch gesture has to turn that jittery number into clean close and open events without flickering and without feeling slow. Pinchgate simulates that signal and measures three pinch detectors (single threshold, hysteresis, dwell) against six stream filters. **No camera, no hardware, no network, zero runtime dependencies, runs in the browser.**

**Live:** https://aditya2375.github.io/pinchgate/

![status](https://github.com/Aditya2375/pinchgate/actions/workflows/ci.yml/badge.svg)

## What this is

[MediaPipe](https://github.com/google-ai-edge/mediapipe) (Apache-2.0) provides hand landmark tracking that a pinch gesture would read. Pinchgate does not run, include or measure MediaPipe, uses none of its code, and is not affiliated with it. It studies the step after the tracker: what to do with a noisy distance. The distance here is **synthetic**: a schedule of six pinches plus Gaussian noise, dropouts that repeat the last value, and rare spikes. Real tracker noise may behave differently, and no hardware was used.

- **Signal.** `docs/signal.js`: 30 frames per second, open 0.14, closed 0.02 (hand sizes), smooth transitions. Noise levels low, mid, high, and shaky (mid plus a 3 Hz tremor, held out).
- **Detectors.** `docs/detect.js`: threshold (closed below 0.065), hysteresis (close below 0.05, open above 0.08), dwell (three frames in a row beyond the far threshold).
- **Filters.** `docs/filters.js`: mean 3 and 9, median 5, exponential smoothing 0.5 and 0.2, and a One Euro filter (Casiez, Roussel, Vogel 2012).
- **Scoring.** `docs/eval.js`: a true event is the noiseless distance crossing 0.065. A detector event matches the first unused true event of the same kind from 5 frames before to 20 after. Unmatched detector events are flicker, unmatched true events are missed.

## Run it

Needs Node 20 or newer.

```bash
git clone https://github.com/Aditya2375/pinchgate && cd pinchgate
make test            # unit, parity locks, static checks
make serve           # http://localhost:8000
npm ci --ignore-scripts && npx playwright install chromium && make browser-test   # optional browser E2E
```

```js
import * as E from "./docs/eval.js";
console.log(E.traceText("high", "euro", "hysteresis", 1));   // one replayed recording
console.log(E.filterTable("hysteresis"));                    // filters under hysteresis
```

## Results

Computed by `docs/eval.js`, locked in `tests/parity.mjs`, and recomputed live on the Results tab (a browser test compares every table to the Node numbers).

### Read this first: what is by construction

Smoothing reduces flicker and adds lag. Hysteresis and dwell remove flicker by waiting. The tables measure how much, in this simulation.

### 1. Filters with a single threshold (200 recordings per row)

| Noise | Filter | Flicker per true event | Missed % | Mean lag (ms) | Worst 5% lag (ms) |
|---|---|---|---|---|---|
| low | raw | 0.03 | 0 | 1 | 33.3 |
| low | mean 3 | 0 | 0 | 35 | 66.7 |
| low | mean 9 | 0 | 0 | 134.9 | 166.7 |
| low | median 5 | 0 | 0 | 67.9 | 100 |
| low | ema 0.5 | 0 | 0 | 30.4 | 33.3 |
| low | ema 0.2 | 0 | 0 | 99.6 | 133.3 |
| low | euro | 0 | 0 | 53.7 | 66.7 |
| mid | raw | 0.64 | 0 | -4 | 33.3 |
| mid | mean 3 | 0.02 | 0 | 35.7 | 66.7 |
| mid | mean 9 | 0 | 0 | 135.8 | 200 |
| mid | median 5 | 0.01 | 0 | 69 | 100 |
| mid | ema 0.5 | 0.02 | 0 | 30.6 | 66.7 |
| mid | ema 0.2 | 0 | 0 | 102.3 | 166.7 |
| mid | euro | 0 | 0 | 53.6 | 100 |
| high | raw | 5.18 | 0 | -35.8 | 33.3 |
| high | mean 3 | 0.7 | 0 | 29.9 | 100 |
| high | mean 9 | 0.04 | 0 | 135.2 | 200 |
| high | median 5 | 0.34 | 0.1 | 66 | 133.3 |
| high | ema 0.5 | 0.88 | 0 | 23 | 100 |
| high | ema 0.2 | 0.12 | 0 | 103.2 | 200 |
| high | euro | 0.24 | 0.1 | 44.3 | 100 |

A raw single threshold flickers 0.64 times per true event at mid noise and 5.18 at high noise.

### 2. Filters with hysteresis

| Noise | Filter | Flicker per true event | Missed % | Mean lag (ms) | Worst 5% lag (ms) |
|---|---|---|---|---|---|
| low | raw | 0 | 0 | 18.6 | 33.3 |
| low | mean 3 | 0 | 0 | 54.1 | 66.7 |
| low | mean 9 | 0 | 0 | 173.4 | 200 |
| low | median 5 | 0 | 0 | 85.4 | 100 |
| low | ema 0.5 | 0 | 0 | 49.7 | 66.7 |
| low | ema 0.2 | 0 | 0 | 147.3 | 200 |
| low | euro | 0 | 0 | 81.2 | 100 |
| mid | raw | 0.12 | 0 | 16.9 | 66.7 |
| mid | mean 3 | 0 | 0 | 55.9 | 100 |
| mid | mean 9 | 0 | 0 | 173.8 | 233.3 |
| mid | median 5 | 0 | 0 | 89.9 | 133.3 |
| mid | ema 0.5 | 0 | 0 | 53.5 | 100 |
| mid | ema 0.2 | 0 | 0 | 150.8 | 233.3 |
| mid | euro | 0 | 0 | 80.7 | 133.3 |
| high | raw | 2.57 | 0 | -9 | 66.7 |
| high | mean 3 | 0.17 | 0 | 54.3 | 133.3 |
| high | mean 9 | 0 | 0 | 175.7 | 266.7 |
| high | median 5 | 0.08 | 0.1 | 94.6 | 200 |
| high | ema 0.5 | 0.18 | 0 | 49.6 | 133.3 |
| high | ema 0.2 | 0.01 | 0 | 151 | 266.7 |
| high | euro | 0.04 | 0.2 | 71.4 | 166.7 |

Hysteresis alone cuts mid-noise flicker from 0.64 to 0.12 per event, at 17 ms of lag against the single threshold's -4 ms, and still flickers 2.57 times per event at high noise. At high noise every filter beats raw, and the One Euro filter and the 5-frame median miss some pinches (0.1 to 0.2% of events) where the others miss none. Missed counts here are small.

### 3. Detectors at mid noise

| Filter | Detector | Flicker per true event | Missed % | Mean lag (ms) |
|---|---|---|---|---|
| raw | threshold | 0.64 | 0 | -4 |
| raw | hysteresis | 0.12 | 0 | 16.9 |
| raw | dwell | 0 | 0 | 96.6 |
| ema 0.5 | threshold | 0.02 | 0 | 30.6 |
| ema 0.5 | hysteresis | 0 | 0 | 53.5 |
| ema 0.5 | dwell | 0 | 0 | 122.1 |
| euro | threshold | 0 | 0 | 53.6 |
| euro | hysteresis | 0 | 0 | 80.7 |
| euro | dwell | 0 | 0 | 147.8 |

Dwell on the raw stream removes mid-noise flicker and costs about 97 ms. Hysteresis with the One Euro filter costs about 81 ms.

### 4. Held out: new seeds and a noise profile nobody tuned on (300 recordings per row)

| Profile | Filter | Flicker per true event | Missed % | Mean lag (ms) | Worst 5% lag (ms) |
|---|---|---|---|---|---|
| mid, new seeds | raw | 0.11 | 0 | 15.9 | 66.7 |
| mid, new seeds | mean 3 | 0 | 0 | 55.8 | 100 |
| mid, new seeds | mean 9 | 0 | 0 | 173.5 | 233.3 |
| mid, new seeds | median 5 | 0 | 0 | 89.6 | 133.3 |
| mid, new seeds | ema 0.5 | 0 | 0 | 52.6 | 100 |
| mid, new seeds | ema 0.2 | 0 | 0 | 150.6 | 233.3 |
| mid, new seeds | euro | 0 | 0 | 80 | 133.3 |
| shaky, new seeds | raw | 0.25 | 0 | 14.9 | 66.7 |
| shaky, new seeds | mean 3 | 0.01 | 0 | 56.9 | 100 |
| shaky, new seeds | mean 9 | 0 | 0 | 173.8 | 233.3 |
| shaky, new seeds | median 5 | 0 | 0 | 91.3 | 166.7 |
| shaky, new seeds | ema 0.5 | 0 | 0 | 53.9 | 100 |
| shaky, new seeds | ema 0.2 | 0 | 0 | 150.8 | 233.3 |
| shaky, new seeds | euro | 0 | 0 | 80.5 | 166.7 |

Hysteresis detector. The One Euro setting was not re-tuned for this profile.

### 5. How the One Euro setting was chosen

| Min cutoff | Beta | Cost | Flicker per event | Mean lag (ms) |
|---|---|---|---|---|
| 0.6 | 5 | 0.25 | 0.02 | 77.8 |
| 1 | 5 | 0.25 | 0.02 | 70.2 |
| 0.3 | 5 | 0.26 | 0.01 | 85.7 |
| 2 | 1 | 0.26 | 0.01 | 83.3 |
| 2 | 5 | 0.27 | 0.04 | 56.6 |
| 2 | 0 | 0.28 | 0.01 | 96.9 |
| 1 | 1 | 0.36 | 0 | 130 |
| 1 | 0 | 0.48 | 0 | 175.7 |
| 0.6 | 1 | 0.49 | 0 | 179.1 |
| 0.3 | 20 | 0.5 | 0.13 | 36.3 |
| 0.6 | 20 | 0.52 | 0.14 | 35.5 |
| 1 | 20 | 0.54 | 0.15 | 34.5 |
| 2 | 20 | 0.61 | 0.17 | 32.3 |
| 0.3 | 1 | 0.73 | 0 | 267.3 |
| 0.6 | 0 | 0.76 | 0 | 279.5 |
| 0.3 | 0 | 1.88 | 0.27 | 400 |

Dev seeds, hysteresis detector, averaged over low, mid and high noise. Cost is flicker per event plus 0.03 per frame of mean lag, a weight chosen by hand. The top two rows tie at 0.25 after rounding; the first in grid order (0.6, 5) is used.

## How it was checked

- Filters against hand-computed values, detectors against hand-written sequences, scoring with negative controls (missed, extra, out-of-window, wrong kind, double match), determinism, and cache keys that include every parameter.
- Mutation checks run by hand: 38 deliberate breakages (filter maths, thresholds, dwell counting, noise terms, scoring window and matching, cache key, tuning cost and order, trace scale) all make the tests fail. Four survived the first round and got direct tests.
- CI runs the tests on Node 20, 22 and 24, the browser test, gitleaks on full history and two semgrep rules (no innerHTML, no eval, no network calls).

## Limits

One synthetic distance, noise independent between frames apart from the tremor, no real tracker errors (lost hands, swapped fingers, depth changes), fixed thresholds, fixed 30 frames per second, and a One Euro setting tuned on the dev seeds. Latency is against the noiseless crossing of one threshold, a convention chosen here. These results are about this simulation, not about MediaPipe.

## License

MIT. Inspired by MediaPipe (Apache-2.0, github.com/google-ai-edge/mediapipe). Pinchgate uses none of its code.
