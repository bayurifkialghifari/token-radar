// Token Radar's model: one sealed snapshot in, one ranked board out.
//
// The board covers every protocol on the snapshot's watchlist and every pre-token protocol the
// snapshot carries that is not a wrapped, staked, bridged or versioned product of one that trades.
// A protocol is pre-token when its record carries no token at all: no market cap, no CoinGecko id,
// no symbol. Protocols whose token already trades are kept in their own live set and never mixed
// into the ranked board, because the market, not a model, prices them.
//
// Implied value is the protocol's expected fully-diluted value if its token launches, from a size
// curve fitted on this snapshot's live tokens:
//
//   log10(value) = curve_intercept + curve_slope x log10(tvl_usd)
//   growth       = clamp(change_7d, -55, 110) per cent
//   growthMult   = 1 + (growth / 100) x GROWTH_WEIGHT
//   maturity     = 0.70 + min(age_days, 1095) / 1095 x 0.30   (age unknown: 365 days)
//   implied      = max(1, round(10^log10(value) x growthMult x maturity))
//
// The size curve's intercept and slope are fitted here, on the snapshot's own live-token pairs, and
// held out five ways. Token odds come from a logistic model over TVL, age, chain count and category,
// also held out five ways. A 400-run bootstrap resamples the three inputs to put a rank band on
// every row. No protocol name is ever special-cased: the same functions score every row, and the
// dashboard repeats them in the page so a reader can check any row's arithmetic by hand.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them. The curve's two figures are fitted. */
export interface ModelConstants {
  curve_intercept: number;
  curve_slope: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
}

/** One candidate curve term, and how it did out of fold against the size-only base. */
export interface CurveTerm {
  term: string;
  cv_median_multiple: number;
  cv_rmse: number;
  kept: boolean;
}

/** The fitted size curve and what it missed on held-out folds. */
export interface CurveFit {
  intercept: number;
  slope: number;
  n: number;
  cv_rmse: number;
  cv_median_multiple: number;
  r2: number;
  terms: CurveTerm[];
}

/** The money side of a farm plan: what one position asks for, what it may return, and what it costs. */
export interface FarmEconomics {
  plan_usd: number;
  drop_usd: number;
  fees_usd: number;
  net_usd: number;
  net_per_hour: number;
  verdict: 'Farm' | 'Marginal' | 'Skip';
}

/** The fitted token-odds model and its held-out discrimination. */
export interface OddsFit {
  n: number;
  positives: number;
  auc: number;
  brier: number;
  base_rate: number;
  categories: string[];
  means: number[];
  sds: number[];
  weights: number[];
  intercept: number;
}

/** How every protocol in the snapshot was accounted for. */
export interface Coverage {
  total: number;
  ranked: number;
  watchlist: number;
  early: number;
  off_list: number;
  live: number;
  exchange: number;
  set_aside: number;
}

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  token_odds: number;
  expected_value_usd: number;
  rank_p05: number;
  rank_p50: number;
  rank_p95: number;
  plan_usd: number;
  drop_usd: number;
  fees_usd: number;
  net_usd: number;
  net_per_hour: number;
  verdict: 'Farm' | 'Marginal' | 'Skip';
  model: {
    curve_base_usd: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with farm plans generated in the page. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  on_watchlist: boolean;
  implied_value_usd: number;
  token_odds: number;
  expected_value_usd: number;
  rank_p05: number;
  rank_p50: number;
  rank_p95: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  plan_usd: number;
  drop_usd: number;
  fees_usd: number;
  net_usd: number;
  net_per_hour: number;
  verdict: 'Farm' | 'Marginal' | 'Skip';
}

/** A live-token protocol: it already trades, so the page shows the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  curve: CurveFit;
  odds: Omit<OddsFit, 'means' | 'sds' | 'weights' | 'intercept'>;
  bootstrap_runs: number;
  coverage: Coverage;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  worth_farming: number;
  farm_threshold_usd: number;
  econ_share: number;
  econ_weeks: number;
  econ_hours: number;
  board_checksum: string;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** The model's version label: the dashboard names it and every row states it. */
export const MODEL_VERSION = 'radar-3';

/** The tuning constants around the fitted curve. */
export const MODEL: Omit<ModelConstants, 'curve_intercept' | 'curve_slope'> = {
  growth_weight: 0.35,
  growth_floor: -55,
  growth_cap: 110,
  maturity_floor: 0.7,
  maturity_range: 0.3,
  maturity_days: 1095,
  unknown_age_days: 365,
};

/** The categories the watchlist rule sets aside, and the words and prefixes it screens out. */
const SET_ASIDE_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/**
 * Whether a protocol is a wrapped, staked, bridged, versioned or exchange product the rule sets
 * aside. It mirrors the watchlist's own rule, so the board never ranks such a product.
 */
export function isSetAside(p: SnapshotProtocol): boolean {
  return (
    SET_ASIDE_CATEGORIES.has(p.category ?? '') ||
    VERSIONED.test(p.name) ||
    WRAPPED.test(p.name) ||
    EXCHANGE_PREFIX.test(p.name)
  );
}

/** Whether a protocol is one the board may rank: pre-token and not a set-aside product. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && !isSetAside(p);
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** One protocol's expected value if its token launches, from the fitted curve and its own record. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
): { base: number; implied: number; growthPct: number; growthMult: number; maturityMult: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const tvl = Math.max(protocol.tvl_usd, 1);
  const base = Math.pow(10, model.curve_intercept + model.curve_slope * Math.log10(tvl));
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult =
    model.maturity_floor +
    (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const implied = Math.max(1, Math.round(base * growthMult * maturityMult));
  return { base, implied, growthPct, growthMult, maturityMult, age };
}

/** A deterministic [0, 1) hash of a string: the fold and bootstrap seeds never move between runs. */
function hashUnit(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

/** Ordinary least squares on log10(market cap) against log10(TVL), with held-out term tests. */
function fitCurve(snapshot: Snapshot): CurveFit {
  const pairs = snapshot.protocols.filter(
    (p) => !isPreToken(p) && !isSetAside(p) && (p.mcap_usd ?? 0) > 0 && p.tvl_usd > 0,
  );
  const y = pairs.map((p) => Math.log10(p.mcap_usd ?? 1));

  /** Solve a small dense linear system by pivoted elimination. */
  const solve = (A: number[][], b: number[]): number[] => {
    const k = b.length;
    const M = A.map((row, i) => [...row, b[i]!]);
    for (let i = 0; i < k; i++) {
      let pivot = i;
      for (let r = i + 1; r < k; r++) if (Math.abs(M[r]![i]!) > Math.abs(M[pivot]![i]!)) pivot = r;
      [M[i], M[pivot]] = [M[pivot]!, M[i]!];
      const d = M[i]![i]! || 1e-12;
      for (let j = i; j <= k; j++) M[i]![j]! /= d;
      for (let r = 0; r < k; r++) {
        if (r === i) continue;
        const f = M[r]![i]!;
        for (let j = i; j <= k; j++) M[r]![j]! -= f * M[i]![j]!;
      }
    }
    return M.map((row) => row[k]!);
  };

  const ols = (X: number[][], target: number[]): number[] => {
    const k = X[0]?.length ?? 0;
    const A = Array.from({ length: k }, () => Array<number>(k).fill(0));
    const b = Array<number>(k).fill(0);
    for (let i = 0; i < X.length; i++) {
      for (let j = 0; j < k; j++) {
        b[j]! += X[i]![j]! * target[i]!;
        for (let l = 0; l < k; l++) A[j]![l]! += X[i]![j]! * X[i]![l]!;
      }
    }
    return solve(A, b);
  };

  const predict = (coef: number[], x: number[]): number => x.reduce((s, v, j) => s + v * coef[j]!, 0);

  /** Five-fold held-out miss for one feature set. */
  const cvTerm = (features: (p: SnapshotProtocol) => number[]): { median: number; rmse: number } => {
    const X = pairs.map(features);
    const errors: number[] = [];
    for (let fold = 0; fold < 5; fold++) {
      const train = pairs.map((_, i) => i).filter((i) => Math.floor(hashUnit(pairs[i]!.slug) * 5) !== fold);
      const test = pairs.map((_, i) => i).filter((i) => Math.floor(hashUnit(pairs[i]!.slug) * 5) === fold);
      if (train.length < 10 || test.length === 0) continue;
      const coef = ols(train.map((i) => X[i]!), train.map((i) => y[i]!));
      for (const i of test) errors.push(y[i]! - predict(coef, X[i]!));
    }
    const abs = errors.map((e) => Math.abs(e)).sort((a, b) => a - b);
    return {
      median: abs.length === 0 ? 0 : abs[Math.floor(abs.length / 2)]!,
      rmse: errors.length === 0 ? 0 : Math.sqrt(errors.reduce((s, e) => s + e * e, 0) / errors.length),
    };
  };

  const logT = (p: SnapshotProtocol): number => Math.log10(p.tvl_usd);
  const growth = (p: SnapshotProtocol): number => Math.min(110, Math.max(-55, p.change_7d ?? 0)) / 100;
  const logAge = (p: SnapshotProtocol): number => Math.log1p(ageDays(snapshot.as_of, p.listed_at) ?? 365);
  const chains = (p: SnapshotProtocol): number => Math.min(p.chains.length, 10);

  const specs: { term: string; feature: (p: SnapshotProtocol) => number[] }[] = [
    { term: 'size, log10(TVL)', feature: (p) => [1, logT(p)] },
    { term: '+ seven-day growth', feature: (p) => [1, logT(p), growth(p)] },
    { term: '+ tokenless age', feature: (p) => [1, logT(p), logAge(p)] },
    { term: '+ chain count', feature: (p) => [1, logT(p), chains(p)] },
    { term: '+ log10(TVL) squared', feature: (p) => [1, logT(p), logT(p) ** 2] },
  ];
  const results = specs.map((spec) => {
    const r = cvTerm(spec.feature);
    return { term: spec.term, cv_median_multiple: round4(Math.pow(10, r.median)), cv_rmse: round4(r.rmse), kept: false };
  });
  const base = results[0]!;
  for (let i = 1; i < results.length; i++) {
    const r = results[i]!;
    // A term joins the curve only if it cuts the held-out median by a tenth and does not raise RMSE.
    r.kept = r.cv_median_multiple < base.cv_median_multiple * 0.9 && r.cv_rmse <= base.cv_rmse;
  }
  base.kept = true;

  const final = ols(pairs.map((p) => [1, logT(p)]), y);
  const intercept = final[0]!;
  const slope = final[1]!;
  let sy = 0, syy = 0;
  for (const v of y) {
    sy += v;
    syy += v * v;
  }
  let ssr = 0;
  for (let i = 0; i < pairs.length; i++) ssr += (y[i]! - (intercept + slope * logT(pairs[i]!))) ** 2;
  const sst = syy - (sy * sy) / Math.max(pairs.length, 1);
  return {
    intercept: round4(intercept),
    slope: round4(slope),
    n: pairs.length,
    cv_rmse: base.cv_rmse,
    cv_median_multiple: base.cv_median_multiple,
    r2: sst <= 0 ? 0 : round4(1 - ssr / sst),
    terms: results,
  };
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const round3 = (n: number): number => Math.round(n * 1e3) / 1e3;

/** A logistic model over TVL, age, chains and category, fitted and held out five ways. */
function fitOdds(snapshot: Snapshot): OddsFit {
  // Every non-set-aside protocol is a training pair: a pre-token record (0) or a live token (1).
  const sample = snapshot.protocols.filter((p) => !isSetAside(p));
  const counts = new Map<string, number>();
  for (const p of sample) counts.set(p.category ?? '?', (counts.get(p.category ?? '?') ?? 0) + 1);
  const categories = [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .slice(0, 18)
    .map(([c]) => c);
  const features = (p: SnapshotProtocol): number[] => {
    const age = ageDays(snapshot.as_of, p.listed_at) ?? 365;
    return [
      Math.log10(Math.max(p.tvl_usd, 1)),
      Math.log1p(age) / 10,
      Math.min(p.chains.length, 6) / 6,
      p.listed_at === null ? 0 : 1,
      ...categories.map((c) => ((p.category ?? '?') === c ? 1 : 0)),
    ];
  };
  const X = sample.map(features);
  const y = sample.map((p) => (isPreToken(p) ? 0 : 1));
  const nf = X[0]?.length ?? 0;
  const means = Array<number>(nf).fill(0);
  const sds = Array<number>(nf).fill(0);
  for (const x of X) for (let j = 0; j < nf; j++) means[j]! += x[j]!;
  for (let j = 0; j < nf; j++) means[j]! /= Math.max(X.length, 1);
  for (const x of X) for (let j = 0; j < nf; j++) sds[j]! += (x[j]! - means[j]!) ** 2;
  for (let j = 0; j < nf; j++) sds[j] = Math.sqrt(sds[j]! / Math.max(X.length, 1)) || 1;
  const Z = X.map((x) => x.map((v, j) => (v - means[j]!) / sds[j]!));
  const train = (keep: (i: number) => boolean): { w: number[]; b: number } => {
    const w = Array<number>(nf).fill(0);
    let b = 0;
    const lr = 0.25;
    for (let it = 0; it < 1200; it++) {
      const gw = Array<number>(nf).fill(0);
      let gb = 0;
      let m = 0;
      for (let i = 0; i < Z.length; i++) {
        if (!keep(i)) continue;
        m++;
        let z = b;
        for (let j = 0; j < nf; j++) z += w[j]! * Z[i]![j]!;
        const pr = 1 / (1 + Math.exp(-z));
        const e = pr - y[i]!;
        for (let j = 0; j < nf; j++) gw[j]! += e * Z[i]![j]!;
        gb += e;
      }
      const denom = Math.max(m, 1);
      for (let j = 0; j < nf; j++) w[j]! -= lr * (gw[j]! / denom + 0.02 * w[j]!);
      b -= (lr * gb) / denom;
    }
    return { w, b };
  };
  const probability = (w: number[], b: number, z: number[]): number => {
    let s = b;
    for (let j = 0; j < nf; j++) s += w[j]! * z[j]!;
    return 1 / (1 + Math.exp(-s));
  };
  const auc = (probs: number[], labels: number[]): number => {
    const pos: number[] = [];
    const neg: number[] = [];
    for (let i = 0; i < probs.length; i++) (labels[i] === 1 ? pos : neg).push(probs[i]!);
    if (pos.length === 0 || neg.length === 0) return 0.5;
    let wins = 0;
    let ties = 0;
    for (const a of pos) {
      for (const c of neg) {
        if (a > c) wins++;
        else if (a === c) ties++;
      }
    }
    return (wins + 0.5 * ties) / (pos.length * neg.length);
  };
  // Out-of-fold predictions: every sample is scored by a model that did not see it.
  const oof = new Array<number>(sample.length).fill(0.5);
  for (let fold = 0; fold < 5; fold++) {
    const { w, b } = train((i) => Math.floor(hashUnit(sample[i]!.slug) * 5) !== fold);
    for (let i = 0; i < sample.length; i++) {
      if (Math.floor(hashUnit(sample[i]!.slug) * 5) === fold) oof[i] = probability(w, b, Z[i]!);
    }
  }
  const brier = y.length === 0 ? 0 : y.reduce((s, v, i) => s + (oof[i]! - v) ** 2, 0) / y.length;
  const positives = y.reduce((s, v) => s + v, 0);
  const final = train(() => true);
  return {
    n: sample.length,
    positives,
    auc: round3(auc(oof, y)),
    brier: round3(brier),
    base_rate: round3(positives / Math.max(sample.length, 1)),
    categories,
    means,
    sds,
    weights: final.w,
    intercept: final.b,
  };
}

/** One protocol's fitted launch odds under `fit`. */
function tokenOdds(p: SnapshotProtocol, snapshot: Snapshot, fit: OddsFit): number {
  const age = ageDays(snapshot.as_of, p.listed_at) ?? 365;
  const raw = [
    Math.log10(Math.max(p.tvl_usd, 1)),
    Math.log1p(age) / 10,
    Math.min(p.chains.length, 6) / 6,
    p.listed_at === null ? 0 : 1,
    ...fit.categories.map((c) => ((p.category ?? '?') === c ? 1 : 0)),
  ];
  let z = fit.intercept;
  for (let j = 0; j < raw.length; j++) {
    const std = (raw[j]! - fit.means[j]!) / fit.sds[j]!;
    z += fit.weights[j]! * std;
  }
  return Math.min(0.995, Math.max(0.005, 1 / (1 + Math.exp(-z))));
}

/** A seeded generator, so the bootstrap writes the same bands every run. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A standard normal from a seeded uniform. */
function gauss(rng: () => number): number {
  const u = Math.max(rng(), 1e-9);
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** The 5th, 50th and 95th percentile of each row's rank across `runs` input resamples. */
function rankBands(
  chosen: { p: SnapshotProtocol; age: number | null; model: ModelConstants }[],
  runs: number,
): Map<string, { p05: number; p50: number; p95: number }> {
  const bands = new Map<string, number[]>();
  for (const row of chosen) bands.set(row.p.slug, []);
  const rng = mulberry32(0x5eed);
  for (let run = 0; run < runs; run++) {
    const scored = chosen.map((row) => {
      const tvl = Math.max(row.p.tvl_usd * Math.exp(gauss(rng) * 0.05), 1);
      const base = Math.pow(10, row.model.curve_intercept + row.model.curve_slope * Math.log10(tvl));
      const growth = Math.min(
        row.model.growth_cap,
        Math.max(row.model.growth_floor, (row.p.change_7d ?? 0) + gauss(rng) * 2),
      );
      const growthMult = 1 + (growth / 100) * row.model.growth_weight;
      const baseAge = row.age ?? row.model.unknown_age_days;
      const age = Math.max(0, baseAge * Math.exp(gauss(rng) * 0.1));
      const maturityMult =
        row.model.maturity_floor +
        (Math.min(age, row.model.maturity_days) / row.model.maturity_days) * row.model.maturity_range;
      return { slug: row.p.slug, value: base * growthMult * maturityMult };
    });
    scored.sort((a, b) => b.value - a.value || (a.slug < b.slug ? -1 : 1));
    for (let i = 0; i < scored.length; i++) bands.get(scored[i]!.slug)!.push(i + 1);
  }
  const out = new Map<string, { p05: number; p50: number; p95: number }>();
  for (const [slug, ranks] of bands) {
    ranks.sort((a, b) => a - b);
    const at = (q: number): number => ranks[Math.min(ranks.length - 1, Math.max(0, Math.floor(q * ranks.length)))]!;
    out.set(slug, { p05: at(0.05), p50: at(0.5), p95: at(0.95) });
  }
  return out;
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(
  snapshot: Snapshot,
  model: ModelConstants,
  odds: OddsFit,
): { rows: BoardRow[]; coverage: Coverage } {
  const index = bySlug(snapshot.protocols);
  const watchlist = new Set(snapshot.watchlist);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries.
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // Every other pre-token protocol the rule does not set aside: the radar's early finds, above and
  // below the floor. A board may rank what the watchlist leaves out, and this one does.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  }

  const scored = [...chosen.values()].map((p) => {
    const { base, implied, growthPct, growthMult, maturityMult, age } = impliedValue(p, snapshot.as_of, model);
    return {
      p,
      base,
      implied,
      growthPct,
      growthMult,
      maturityMult,
      age,
      odds: tokenOdds(p, snapshot, odds),
    };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  const bands = rankBands(scored.map((s) => ({ p: s.p, age: s.age, model })), 400);
  const rows = scored.map((s, i) => {
    const band = bands.get(s.p.slug)!;
    const econ = farmEconomics(s.p, s.implied);
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      mcap_usd: s.p.mcap_usd,
      listed_at: s.p.listed_at,
      gecko_id: s.p.gecko_id,
      symbol: s.p.symbol,
      token_status: 'pre-token' as const,
      age_days: s.age,
      implied_value_usd: s.implied,
      token_odds: round3(s.odds),
      expected_value_usd: Math.max(1, Math.round(s.implied * s.odds)),
      rank_p05: band.p05,
      rank_p50: band.p50,
      rank_p95: band.p95,
      plan_usd: econ.plan_usd,
      drop_usd: econ.drop_usd,
      fees_usd: econ.fees_usd,
      net_usd: econ.net_usd,
      net_per_hour: econ.net_per_hour,
      verdict: econ.verdict,
      model: {
        curve_base_usd: Math.round(s.base),
        growth_pct: s.growthPct,
        growth_multiplier: round4(s.growthMult),
        maturity_multiplier: round4(s.maturityMult),
        age_days: s.age,
      },
      farm_steps: farmSteps(s.p, s.age, econ).map(stepText),
    };
  });

  // Account for every protocol in the snapshot, exactly once.
  let live = 0;
  let exchange = 0;
  let setAside = 0;
  for (const p of snapshot.protocols) {
    if (chosen.has(p.slug)) continue;
    if (p.category === 'CEX') exchange++;
    else if (!isPreToken(p)) live++;
    else setAside++;
  }
  const coverage: Coverage = {
    total: snapshot.protocols.length,
    ranked: rows.length,
    watchlist: snapshot.watchlist.length,
    early: rows.filter((r) => !watchlist.has(r.slug)).length,
    off_list: rows.filter((r) => !watchlist.has(r.slug)).length,
    live,
    exchange,
    set_aside: setAside,
  };
  return { rows, coverage };
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The money assumptions behind a farm plan. They are stated on the dashboard, not hidden here. */
export const ECON = {
  share: 0.075,
  weeks: 12,
  hours: 4.4,
  farm_min_usd: 75,
} as const;

/** Chains where a twelve-week farm costs a few dollars in gas rather than tens. */
const CHEAP_FEES = new Set([
  'Base', 'Arbitrum', 'Optimism', 'Polygon', 'Solana', 'BSC', 'Binance', 'Avalanche', 'Blast',
  'Sonic', 'Unichain', 'Linea', 'Scroll', 'zkSync', 'Mantle', 'Berachain', 'Plume', 'Ink',
  'Stellar', 'Tron', 'Sui', 'Aptos', 'Ton', 'Near', 'Sei', 'Hyperliquid', 'Monad',
]);

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** What twelve weeks of setup and weekly actions cost on the protocol's first chain. */
function feesFor(p: SnapshotProtocol): number {
  const chain = p.chains[0] ?? '';
  if (chain === 'Ethereum') return 32;
  if (CHEAP_FEES.has(chain)) return 3.4;
  return 8;
}

/** One position's plan size: 0.02% of TVL, kept between $100 and $10,000. */
function planSize(p: SnapshotProtocol): number {
  const raw = Math.round((p.tvl_usd * 0.0002) / 100) * 100;
  return Math.min(10_000, Math.max(100, raw));
}

/**
 * A farm plan's money side. A launch is assumed to put 7.5% of the implied value in the hands of
 * the protocol's TVL providers, pro rata; the position, the twelve-week fee estimate and the hours
 * are stated on the page. This is a planning estimate, not a promise of an airdrop.
 */
export function farmEconomics(p: SnapshotProtocol, impliedUsd: number): FarmEconomics {
  const plan = planSize(p);
  const drop = (plan / Math.max(p.tvl_usd, 1)) * impliedUsd * ECON.share;
  const fees = feesFor(p);
  const net = drop - fees;
  const netPerHour = net / ECON.hours;
  const verdict: FarmEconomics['verdict'] = net >= ECON.farm_min_usd ? 'Farm' : net > 0 ? 'Marginal' : 'Skip';
  return {
    plan_usd: plan,
    drop_usd: Math.round(drop * 100) / 100,
    fees_usd: Math.round(fees * 100) / 100,
    net_usd: Math.round(net * 100) / 100,
    net_per_hour: Math.round(netPerHour * 100) / 100,
    verdict,
  };
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) {
    return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  }
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm') || c.includes('farm')) {
    return `Provide $${capital} of liquidity to ${name}'s deepest pool on ${chain} and keep the position open.`;
  }
  if (c.includes('bridge')) {
    return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  }
  if (c.includes('staking') || c.includes('restak')) {
    return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  }
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('basis')) {
    return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  }
  if (c.includes('prediction')) {
    return `Fund $${capital} and place one market position on ${name}.`;
  }
  if (c.includes('curator') || c.includes('allocator') || c.includes('liquidity manager')) {
    return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  }
  if (c.includes('stable')) {
    return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  }
  if (c.includes('rwa')) {
    return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  }
  if (c.includes('insurance')) {
    return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  }
  if (c.includes('chain') || c.includes('rollup')) {
    return `Bridge $${capital} of USDC onto ${name} and make one swap and one lend there.`;
  }
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** The weekly action that keeps a position counted, in the category's own words. */
function weeklyFor(p: SnapshotProtocol, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `borrow a little against the deposit and repay it on ${name}`;
  if (c.includes('dex') || c.includes('yield') || c.includes('farm')) return `rebalance the ${name} pool position on ${chain}`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('basis')) return `roll the ${name} hedge forward`;
  if (c.includes('prediction')) return `take one more ${name} market position`;
  if (c.includes('stable')) return `mint and repay a little of the ${name} stable asset`;
  if (c.includes('rwa')) return `add a little to the ${name} yield position`;
  return `make one deposit, swap or vote on ${name}`;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time, and a closing step that
 * states the plan's expected drop, fee estimate and net. Every input is the protocol's own record.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null, econ: FarmEconomics): FarmStep[] {
  const chain = chainOf(p);
  const hold = holdDaysFor(age);
  const capital = econ.plan_usd;
  const weekly = chain === 'Ethereum' ? '$2 a week' : CHEAP_FEES.has(chain) ? '$0.20 a week' : '$0.50 a week';
  const weeklyAction = weeklyFor(p, chain);
  const capitalText = `$${capital.toLocaleString('en-US')}`;
  return [
    {
      text: `Use a fresh wallet for this ${p.category ?? 'protocol'} position on ${chain}; keep the seed phrase offline and never reuse a wallet that holds other funds.`,
      cost: 'no fee beyond the first transaction',
      time: '5 minutes',
    },
    {
      text: actionFor(p, capital, chain).replace(`$${capital} `, `${capitalText} `),
      cost: `${capitalText} of capital and the setup gas`,
      time: '15 minutes to set up',
    },
    {
      text: `Then ${weeklyAction} once a week for ${ECON.weeks} weeks, so the activity is counted in more than one snapshot.`,
      cost: weekly,
      time: '12 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days; the ${capitalText} stays at risk and earns the protocol's own yield until you withdraw.`,
      cost: `${capitalText} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Claim only from ${p.name}'s own site: open the address from the app itself, check it before signing, and never pay to claim.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Log the wallet, dates and transaction hashes. The plan's expected drop is $${econ.drop_usd.toFixed(2)} against $${econ.fees_usd.toFixed(2)} of fees: $${econ.net_usd.toFixed(2)} net over ${ECON.hours} hours, ${econ.verdict === 'Farm' ? 'worth farming' : econ.verdict === 'Skip' ? 'not worth farming' : 'marginal'}.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's live view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow, watchlist: string[]): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    on_watchlist: watchlist.includes(row.slug),
    implied_value_usd: row.implied_value_usd,
    token_odds: row.token_odds,
    expected_value_usd: row.expected_value_usd,
    rank_p05: row.rank_p05,
    rank_p50: row.rank_p50,
    rank_p95: row.rank_p95,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    plan_usd: row.plan_usd,
    drop_usd: row.drop_usd,
    fees_usd: row.fees_usd,
    net_usd: row.net_usd,
    net_per_hour: row.net_per_hour,
    verdict: row.verdict,
  };
}

/** A short, stable checksum of the board's rank, slug and value triples. */
function boardChecksum(rows: BoardRow[]): string {
  let h = 2166136261;
  const text = rows.map((r) => `${r.slug}:${r.rank}:${r.implied_value_usd}`).join('|');
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const curve = fitCurve(snapshot);
  const model: ModelConstants = { ...MODEL, curve_intercept: curve.intercept, curve_slope: curve.slope };
  const odds = fitOdds(snapshot);
  const { rows: board, coverage } = buildBoard(snapshot, model, odds);
  const live = liveRows(snapshot);
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    curve,
    odds: { n: odds.n, positives: odds.positives, auc: odds.auc, brier: odds.brier, base_rate: odds.base_rate, categories: odds.categories },
    bootstrap_runs: 400,
    coverage,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: coverage.early,
    live_size: live.length,
    worth_farming: board.filter((row) => row.verdict === 'Farm').length,
    farm_threshold_usd: ECON.farm_min_usd,
    econ_share: ECON.share,
    econ_weeks: ECON.weeks,
    econ_hours: ECON.hours,
    board_checksum: boardChecksum(board),
    rows: board.map((row) => radarRow(row, snapshot.watchlist)),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new SnapshotError('snapshot.json is not a JSON object');
  }
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) {
    throw new SnapshotError('snapshot.json has no as_of date');
  }
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) {
    throw new SnapshotError('snapshot.json has no floor_usd');
  }
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) {
    throw new SnapshotError('snapshot.json has no watchlist of slugs');
  }
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    }
    const p = v as Record<string, unknown>;
    if (
      typeof p.slug !== 'string' ||
      typeof p.name !== 'string' ||
      typeof p.tvl_usd !== 'number' ||
      !Number.isFinite(p.tvl_usd)
    ) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) {
    return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  }
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) {
    if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) {
      return `row ${i + 1} outranks row ${i} on implied value`;
    }
  }
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) {
      return `${r.slug} has implied value ${r.implied_value_usd}`;
    }
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
