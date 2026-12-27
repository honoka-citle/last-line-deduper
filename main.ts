import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const inDir = process.env.MAKEFUN_INPUT_DIR ?? "/input";
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const name = readdirSync(inDir).find((n) => n.endsWith(".in"));
const buf = readFileSync(inDir + "/" + name);
const size = buf.length;

// Estimate the line count from a sample so the table starts near its
// final size; it still grows if the estimate is far off.
const sampleEnd = size < 8192 ? size : 8192;
let sampleLines = 0;
for (let i = buf.indexOf(10, 0); i !== -1 && i < sampleEnd; i = buf.indexOf(10, i + 1)) {
  sampleLines++;
}
let estLines = sampleLines > 0 ? Math.ceil((size / sampleEnd) * sampleLines) : 16;
if (estLines < 16) estLines = 16;

let cap = 1024;
while (cap < estLines) cap *= 2;
let mask = cap - 1;
// keys: 0 = empty; >0 = packed bytes of a line of at most 6 bytes;
// <0 = -(start + 1) of a longer line, whose length/hash sit beside it.
let keys = new Float64Array(cap);
let lens = new Int32Array(cap);
let hashes = new Uint32Array(cap);
let used = 0;

function grow() {
  const oldKeys = keys;
  const oldLens = lens;
  const oldHashes = hashes;
  cap *= 2;
  mask = cap - 1;
  keys = new Float64Array(cap);
  lens = new Int32Array(cap);
  hashes = new Uint32Array(cap);
  for (let i = 0; i < oldKeys.length; i++) {
    const k = oldKeys[i];
    if (k === 0) continue;
    let idx = oldHashes[i] & mask;
    while (keys[idx] !== 0) idx = (idx + 1) & mask;
    keys[idx] = k;
    lens[idx] = oldLens[i];
    hashes[idx] = oldHashes[i];
  }
}

// Kept line starts, collected back to front.
let kept = new Int32Array(estLines > 1024 ? estLines : 1024);
let keptEnds = new Int32Array(kept.length);
let keptCount = 0;

// Walk the bytes backwards. The hash runs over the line's bytes in
// reverse order, and `pack` holds them base-256 while the line is
// short enough for that to be exact.
let lineEnd = size - 1; // index of the LF ending the current line
let h = 0x811c9dc5;
let pack = 0;
for (let i = size - 2; i >= -1; i--) {
  const b = i >= 0 ? buf[i] : 10;
  if (b !== 10) {
    h = Math.imul(h ^ b, 0x01000193);
    pack = pack * 256 + b;
    continue;
  }
  const start = i + 1;
  const len = lineEnd - start;
  const hash = (h ^ Math.imul(len + 1, 0x9e3779b1)) >>> 0;
  let idx = hash & mask;
  let duplicate = false;
  for (;;) {
    const k = keys[idx];
    if (k === 0) break;
    if (len <= 6) {
      if (k === pack) {
        duplicate = true;
        break;
      }
    } else if (k < 0 && lens[idx] === len && hashes[idx] === hash) {
      const other = -k - 1;
      let same = true;
      for (let j = 0; j < len; j++) {
        if (buf[start + j] !== buf[other + j]) {
          same = false;
          break;
        }
      }
      if (same) {
        duplicate = true;
        break;
      }
    }
    idx = (idx + 1) & mask;
  }
  if (!duplicate) {
    keys[idx] = len <= 6 ? pack : -(start + 1);
    lens[idx] = len;
    hashes[idx] = hash;
    used++;
    if (used * 10 > cap * 7) grow();
    if (keptCount === kept.length) {
      const bigger = new Int32Array(kept.length * 2);
      bigger.set(kept);
      kept = bigger;
      const biggerEnds = new Int32Array(keptEnds.length * 2);
      biggerEnds.set(keptEnds);
      keptEnds = biggerEnds;
    }
    kept[keptCount] = start;
    keptEnds[keptCount] = lineEnd + 1;
    keptCount++;
  }
  lineEnd = i;
  h = 0x811c9dc5;
  pack = 0;
}

// Compact the kept lines to the front, in forward order.
let writePos = 0;
for (let n = keptCount - 1; n >= 0; n--) {
  const start = kept[n];
  const end = keptEnds[n];
  if (writePos !== start) buf.copyWithin(writePos, start, end);
  writePos += end - start;
}

writeFileSync(outDir + "/" + name.slice(0, -3) + ".out", buf.subarray(0, writePos));
