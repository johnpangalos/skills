// compare's arithmetic: `node --test "brute-force-wall/scripts/*.test.ts"`, from the repo root.
import assert from "node:assert/strict";
import { test } from "node:test";
import { lastNumber, verdict } from "./compare.ts";

// a small seeded generator, so a failure repeats
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("C1 with six pairs only a difference that points the same way every time is real", () => {
  const a = [100, 101, 99, 100, 102, 98];
  assert.equal(verdict(a, a.map(x => x * 0.9)).real, true);
  assert.equal(verdict(a, [90, 91, 89, 90, 92, 99]).real, false, "one of six went the other way");
  assert.throws(() => verdict([1, 2, 3, 4, 5], [1, 2, 3, 4, 5]), /6 or more/);
  assert.throws(() => verdict(a, [0, 1, 1, 1, 1, 1]), /above 0/);
});

test("C2 the estimate and its range hold the true ratio, and an outlier doesn't hide it", () => {
  const r = rng(7);
  const a = Array.from({ length: 12 }, () => 100 * (1 + 0.04 * (r() - 0.5)));
  const b = Array.from({ length: 12 }, () => 80 * (1 + 0.04 * (r() - 0.5)));
  b[3] = 400; // the machine did something else for a while
  const v = verdict(a, b);
  assert.ok(v.real && v.low < 0.8 && v.high > 0.8 && Math.abs(v.ratio - 0.8) < 0.02, JSON.stringify(v));
});

test("C3 the same build against itself is called real at most about one time in twenty", () => {
  const r = rng(11);
  for (const n of [6, 10, 25]) {
    let wrong = 0;
    for (let i = 0; i < 2000; i++) {
      const noisy = () => Array.from({ length: n }, () => 100 * (1 + 0.3 * r() * r()));
      if (verdict(noisy(), noisy()).real) wrong++;
    }
    assert.ok(wrong / 2000 < 0.065, `${n} pairs: ${wrong} of 2000`);
  }
});

test("C4 no difference at all is noise, and many pairs work", () => {
  const same = new Array(200).fill(5);
  assert.deepEqual(verdict(same, same), { a: 5, b: 5, ratio: 1, low: 1, high: 1, real: false });
});

test("C5 lastNumber reads the last number, not digits inside a name", () => {
  assert.equal(lastNumber("run 1: 12.5 ms\npeak 340.25 MB in build v2\n"), 340.25);
  assert.equal(lastNumber("1.5e3\n"), 1500);
  assert.equal(lastNumber("score: 12ms"), 12);
  assert.equal(lastNumber("total 1,234,567 bytes"), 1234567);
  assert.equal(lastNumber("done"), undefined);
});
