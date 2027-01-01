// The arithmetic behind the driver's compare: is the difference between two builds, measured in
// pairs by turns, real or noise? Wilcoxon's signed-rank test on the pairs' log ratios, and the
// range that goes with it: exact for any number of pairs, no assumption about how the noise is
// spread but that it falls the same way on both sides, and one slow outlier moves little.

export const MIN_PAIRS = 6; // with fewer, no result can reach 95%

export type Verdict = {
  a: number; // medians
  b: number;
  ratio: number; // b over a, the middle estimate
  low: number; // the 95% range of that ratio
  high: number;
  real: boolean; // the range leaves out "no difference"
};

export function verdict(a: number[], b: number[]): Verdict {
  if (a.length !== b.length || a.length < MIN_PAIRS) throw new Error(`needs ${MIN_PAIRS} or more pairs`);
  if ([...a, ...b].some(x => !(x > 0) || !Number.isFinite(x))) throw new Error("needs numbers above 0");
  const d = a.map((x, i) => Math.log(b[i]! / x));
  // every pair's average with every other, and with itself: the range is read off this list
  const means: number[] = [];
  for (let i = 0; i < d.length; i++) for (let j = i; j < d.length; j++) means.push((d[i]! + d[j]!) / 2);
  means.sort((x, y) => x - y);
  const skip = cut(d.length);
  const low = Math.exp(means[skip]!);
  const high = Math.exp(means[means.length - 1 - skip]!);
  return { a: median(a), b: median(b), ratio: Math.exp(median(means)), low, high, real: low > 1 || high < 1 };
}

// How many averages to leave off each end for 95%: the most whose chance, were there no
// difference, stays within 2.5% a side.
function cut(n: number): number {
  // the chance of each signed-rank sum: every rank counts or doesn't, with even odds
  let p = [1];
  for (let rank = 1; rank <= n; rank++) {
    const next = new Array<number>(p.length + rank).fill(0);
    p.forEach((x, sum) => {
      next[sum]! += x / 2;
      next[sum + rank]! += x / 2;
    });
    p = next;
  }
  let k = 0;
  let below = p[0]!;
  while (below + p[k + 1]! <= 0.025) below += p[++k]!;
  return k;
}

export function median(xs: number[]): number {
  const s = [...xs].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

// The last number a command printed: a benchmark's own result, a size, a memory reading.
export function lastNumber(text: string): number | undefined {
  // 1,234 is one number
  const m = text.replace(/(\d),(?=\d{3}(?!\d))/g, "$1").match(/(?<![\w.])-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi)?.at(-1);
  return m === undefined ? undefined : Number(m);
}
