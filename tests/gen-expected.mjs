// regenerates tests/expected.json from the engine. Run by hand after an intended change, then review the diff.
import { writeFileSync } from "node:fs";
import * as E from "../docs/eval.js";
const t = { cfg: E.CFG, thr: E.filterTable("threshold"), hyst: E.filterTable("hysteresis"), det: E.detectorTable(), held: E.heldTable(), tune: E.tuneEuro() };
writeFileSync(new URL("./expected.json", import.meta.url), JSON.stringify(t, null, 1) + "\n");
