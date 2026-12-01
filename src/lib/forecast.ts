/**
 * Statistical AI engine for sales forecasting.
 *
 * No external calls — everything is computed in-process on live order data.
 * Models:
 *   1. WMA4   – weighted moving average, most recent week weighted heaviest
 *   2. TREND  – least-squares linear regression of weekly revenue
 *   3. BLEND  – 50/50 blend of WMA4 and TREND
 * The model with the lowest in-sample backtest MAE is used for the projection,
 * with a ±1.28σ residual band (~80% confidence).
 */

export type WeekPoint = { label: string; start: Date; value: number };

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Bucket revenue into Monday-start weeks; oldest last N complete weeks + current partial week. */
export function weeklySeries(
  orders: { date: Date; total: number }[],
  weeks = 26
): WeekPoint[] {
  const now = new Date();
  // Start of the current week (Monday, local)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dow = (today.getDay() + 6) % 7; // Monday = 0
  const currentWeekStart = new Date(today.getFullYear(), today.getMonth(), today.getDate() - dow);

  const buckets: WeekPoint[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const start = new Date(currentWeekStart.getTime() - i * WEEK_MS);
    buckets.push({
      label: start.toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
      start,
      value: 0,
    });
  }
  const firstStart = buckets[0].start.getTime();
  for (const o of orders) {
    const t = o.date.getTime();
    if (t < firstStart) continue;
    const idx = Math.floor((t - firstStart) / WEEK_MS);
    if (idx >= 0 && idx < buckets.length) buckets[idx].value += o.total;
  }
  return buckets;
}

/** One-step-ahead WMA(4) prediction for index i using only data before i. */
function wma4At(series: number[], i: number, weights = [1, 2, 3, 4]): number | null {
  if (i < 4) return null;
  let num = 0;
  let den = 0;
  for (let j = 0; j < 4; j++) {
    const w = weights[j];
    num += series[i - 4 + j] * w;
    den += w;
  }
  return den > 0 ? num / den : null;
}

function linReg(ys: number[]) {
  const n = ys.length;
  let sx = 0, sy = 0, sxy = 0, sxx = 0;
  for (let i = 0; i < n; i++) {
    sx += i;
    sy += ys[i];
    sxy += i * ys[i];
    sxx += i * i;
  }
  const denom = n * sxx - sx * sx;
  const slope = denom !== 0 ? (n * sxy - sx * sy) / denom : 0;
  const intercept = n > 0 ? (sy - slope * sx) / n : 0;
  return { slope, intercept };
}

export type ModelName = "WMA4" | "TREND" | "BLEND";

export function backtestMae(series: number[], model: ModelName) {
  let err = 0;
  let n = 0;
  const residuals: number[] = [];
  for (let i = 4; i < series.length; i++) {
    let pred: number | null = null;
    const wma = wma4At(series, i);
    const { slope, intercept } = linReg(series.slice(0, i));
    const trendHere = intercept + slope * i;
    if (model === "WMA4") pred = wma;
    else if (model === "TREND") pred = trendHere;
    else pred = wma !== null ? (wma + trendHere) / 2 : trendHere;
    if (pred === null || !Number.isFinite(pred)) continue;
    const e = Math.abs(pred - series[i]);
    err += e;
    residuals.push(series[i] - pred);
    n += 1;
  }
  return { mae: n > 0 ? err / n : Infinity, residuals };
}

function stddev(values: number[]) {
  if (values.length < 2) return 0;
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  const v = values.reduce((s, v) => s + (v - mean) ** 2, 0) / (values.length - 1);
  return Math.sqrt(Math.max(0, v));
}

function predictNext(series: number[], model: ModelName, horizonWeeks: number) {
  const n = series.length;
  const preds: number[] = [];
  const { slope, intercept } = linReg(series);
  for (let h = 0; h < horizonWeeks; h++) {
    const ext = series.concat(preds);
    const wma = wma4At(ext, ext.length, [1, 2, 3, 4]) ?? ext.reduce((a, b) => a + b, 0) / ext.length;
    const trend = Math.max(0, intercept + slope * (n + h));
    let value: number;
    if (model === "WMA4") value = wma;
    else if (model === "TREND") value = trend;
    else value = (wma + trend) / 2;
    preds.push(Math.max(0, value));
  }
  return preds;
}

export type ForecastResult = {
  model: ModelName;
  modelMae: number;
  candidateMae: Record<ModelName, number>;
  points: { label: string; value: number; upper: number; lower: number }[];
  horizonWeeks: number;
  next30Days: number;
  next90Days: number;
  lowConfidence: boolean;
  weeklyAvg: number;
};

export function buildForecast(weeklyValues: number[], horizonWeeks = 12): ForecastResult {
  const series = weeklyValues.slice();
  while (series.length < 4) series.unshift(0); // pad so WMA can bootstrap
  const candidateMae: Record<ModelName, number> = {
    WMA4: backtestMae(series, "WMA4").mae,
    TREND: backtestMae(series, "TREND").mae,
    BLEND: backtestMae(series, "BLEND").mae,
  };
  let model: ModelName = "BLEND";
  if ((candidateMae.WMA4 <= candidateMae.BLEND && candidateMae.WMA4 <= candidateMae.TREND)) model = "WMA4";
  else if (candidateMae.TREND < candidateMae.WMA4 && candidateMae.TREND <= candidateMae.BLEND) model = "TREND";
  else model = "BLEND";

  const { residuals } = backtestMae(series, model);
  const band = 1.28 * (stddev(residuals) || stddev(series) || 0);
  const preds = predictNext(series, model, horizonWeeks);

  const today = new Date();
  const dow = (today.getDay() + 6) % 7;
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - dow);

  const points = preds.map((value, i) => {
    const weekStart = new Date(start.getTime() + (i + 1) * WEEK_MS);
    return {
      label: weekStart.toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
      value,
      upper: value + band,
      lower: Math.max(0, value - band),
    };
  });

  const sum = (n: number) => points.slice(0, n).reduce((s, p) => s + p.value, 0);
  const next30Days = (sum(5) * 30) / 35; // 4–5 weeks scaled to 30 days
  const next90Days = (sum(13) * 90) / 91; // ~13 weeks scaled to 90 days
  const weeklyAvg = preds.reduce((s, v) => s + v, 0) / (preds.length || 1);
  const nonzeroWeeks = series.filter((v) => v > 0).length;

  return {
    model,
    modelMae: candidateMae[model],
    candidateMae,
    points,
    horizonWeeks,
    next30Days,
    next90Days,
    weeklyAvg,
    lowConfidence: nonzeroWeeks < 8,
  };
}

/** Per-product weekly demand (last 12 weeks, ending now). */
export function weeklyDemand(
  items: { productId: string; qty: number; date: Date }[],
  weeks = 12
): Map<string, number[]> {
  const today = new Date();
  const dow = (today.getDay() + 6) % 7;
  const currentWeekStart = new Date(today.getFullYear(), today.getMonth(), today.getDate() - dow);
  const firstStart = currentWeekStart.getTime() - (weeks - 1) * WEEK_MS;

  const map = new Map<string, number[]>();
  for (const it of items) {
    const t = it.date.getTime();
    if (t < firstStart) continue;
    const idx = Math.floor((t - firstStart) / WEEK_MS);
    if (idx < 0 || idx >= weeks) continue;
    const arr = map.get(it.productId) || Array.from({ length: weeks }, () => 0);
    arr[idx] += it.qty;
    map.set(it.productId, arr);
  }
  return map;
}
