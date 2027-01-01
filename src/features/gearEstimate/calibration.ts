/**
 * Calibracao manual e aprendizado por agrupamento (apenas sugestao).
 * Nada aqui sobrescreve calibracao manual sem confirmacao explicita.
 */

import type { TelemetrySample } from '../telemetry/contract';
import {
  checkLearnableSample,
  DEFAULT_GEAR_COUNT,
  isStableTracker,
  MAX_GEAR_COUNT,
  RATIO_TOLERANCE,
  STABLE_WINDOW_MS,
  updateStabilityTracker,
  validateRatioOrder,
} from './evaluator';
import type {
  GearRatioEntry,
  StabilityTracker,
} from './types';

export const MAX_LEARNING_SAMPLES = 240;
export const MIN_SAMPLES_PER_CLUSTER = 2;

export interface ManualCaptureResult {
  ok: boolean;
  entry: GearRatioEntry | null;
  reason: string | null;
}

export interface CalibrationMutationResult {
  ok: boolean;
  ratios: GearRatioEntry[];
  reason: string | null;
}

export interface LearningUpdateResult {
  samples: number[];
  tracker: StabilityTracker;
  added: boolean;
  reason: string | null;
}

export interface SuggestionResult {
  ok: boolean;
  suggestions: GearRatioEntry[];
  reason: string | null;
}

/** Captura manual exige condicoes de aprendizado + ~1 s de leitura estavel. */
export function captureManualRatio(
  sample: TelemetrySample,
  gear: number,
  tracker: StabilityTracker,
  wallClockMs: number,
  stableWindowMs = STABLE_WINDOW_MS,
): ManualCaptureResult {
  if (!Number.isInteger(gear) || gear < 1 || gear > MAX_GEAR_COUNT) {
    return {
      ok: false,
      entry: null,
      reason: `Marcha invalida: ${String(gear)} (esperado 1..${MAX_GEAR_COUNT}).`,
    };
  }
  const check = checkLearnableSample(sample);
  if (!check.ok || check.ratio === null) {
    return { ok: false, entry: null, reason: check.reason };
  }
  const nextTracker = updateStabilityTracker(tracker, check.ratio, sample.tMonoMs);
  if (!isStableTracker(nextTracker, sample.tMonoMs, stableWindowMs)) {
    return {
      ok: false,
      entry: null,
      reason: 'Mantenha velocidade, RPM e marcha estaveis por cerca de 1 s antes de capturar.',
    };
  }
  return {
    ok: true,
    entry: {
      gear,
      ratio: nextTracker.meanRatio,
      source: 'manual',
      capturedAtMs: Number.isFinite(wallClockMs) ? wallClockMs : null,
    },
    reason: null,
  };
}

/** Adiciona/substitui ratio manual; rejeita ordem nao estritamente decrescente. */
export function setManualRatio(
  ratios: ReadonlyArray<GearRatioEntry>,
  entry: GearRatioEntry,
): CalibrationMutationResult {
  if (entry.source !== 'manual') {
    return {
      ok: false,
      ratios: [...ratios],
      reason: 'Somente captura manual pode definir calibracao manual.',
    };
  }
  const others = ratios.filter(item => item.gear !== entry.gear);
  const next = [...others, entry].sort((a, b) => a.gear - b.gear);
  const order = validateRatioOrder(next);
  if (!order.valid) {
    return { ok: false, ratios: [...ratios], reason: order.reason };
  }
  return { ok: true, ratios: next, reason: null };
}

/** Define quantidade de marchas, descartando calibracoes acima do novo limite. */
export function setGearCount(
  ratios: ReadonlyArray<GearRatioEntry>,
  gearCount: number,
): CalibrationMutationResult {
  if (!Number.isInteger(gearCount) || gearCount < 1 || gearCount > MAX_GEAR_COUNT) {
    return {
      ok: false,
      ratios: [...ratios],
      reason: `Numero de marchas invalido (esperado 1..${MAX_GEAR_COUNT}).`,
    };
  }
  const next = ratios.filter(item => item.gear <= gearCount);
  const order = validateRatioOrder(next);
  if (!order.valid) {
    return { ok: false, ratios: [...ratios], reason: order.reason };
  }
  return { ok: true, ratios: next, reason: null };
}

/** Coleta ratios validos e estaveis por ~1 s para sugestao por agrupamento. */
export function addLearningSample(
  sample: TelemetrySample,
  tracker: StabilityTracker,
  samples: ReadonlyArray<number>,
  wallClockMs: number,
  stableWindowMs = STABLE_WINDOW_MS,
): LearningUpdateResult {
  const check = checkLearnableSample(sample);
  if (!check.ok || check.ratio === null) {
    return {
      samples: [...samples],
      tracker,
      added: false,
      reason: check.reason,
    };
  }
  const nextTracker = updateStabilityTracker(tracker, check.ratio, sample.tMonoMs);
  if (!isStableTracker(nextTracker, sample.tMonoMs, stableWindowMs)) {
    return {
      samples: [...samples],
      tracker: nextTracker,
      added: false,
      reason: 'Aguardando ~1 s de leitura estavel para aprender.',
    };
  }
  const nextSamples =
    samples.length >= MAX_LEARNING_SAMPLES
      ? [...samples.slice(samples.length - MAX_LEARNING_SAMPLES + 1), nextTracker.meanRatio]
      : [...samples, nextTracker.meanRatio];
  return {
    samples: nextSamples,
    tracker: nextTracker,
    added: true,
    reason: null,
  };
}

interface Cluster {
  sum: number;
  count: number;
  mean: number;
}

function buildClusters(
  sortedDesc: ReadonlyArray<number>,
  tolerance: number,
): Cluster[] {
  const clusters: Cluster[] = [];
  for (const value of sortedDesc) {
    const target = clusters.find(
      c => Math.abs(value - c.mean) / c.mean <= tolerance,
    );
    if (target) {
      target.sum += value;
      target.count += 1;
      target.mean = target.sum / target.count;
    } else {
      clusters.push({ sum: value, count: 1, mean: value });
    }
  }
  // Cluster formado incrementalmente pode aproximar medias de grupos vizinhos.
  let merged = true;
  while (merged) {
    merged = false;
    for (let i = 0; i < clusters.length - 1; i += 1) {
      const a = clusters[i];
      const b = clusters[i + 1];
      if (Math.abs(a.mean - b.mean) / Math.max(a.mean, b.mean) <= tolerance) {
        const sum = a.sum + b.sum;
        const count = a.count + b.count;
        clusters.splice(i, 2, { sum, count, mean: sum / count });
        merged = true;
        break;
      }
    }
  }
  return clusters;
}

/**
 * Sugere ratios por agrupamento dos ratios observados.
 * Nunca e aplicada automaticamente: exige confirmacao em `applySuggestedRatios`.
 */
export function deriveSuggestedRatios(
  samples: ReadonlyArray<number>,
  gearCount = DEFAULT_GEAR_COUNT,
  tolerance = RATIO_TOLERANCE,
  wallClockMs: number | null = null,
): SuggestionResult {
  if (!Number.isInteger(gearCount) || gearCount < 1 || gearCount > MAX_GEAR_COUNT) {
    return {
      ok: false,
      suggestions: [],
      reason: `Numero de marchas invalido (esperado 1..${MAX_GEAR_COUNT}).`,
    };
  }
  const valid = samples.filter(value => Number.isFinite(value) && value > 0);
  if (valid.length < gearCount * MIN_SAMPLES_PER_CLUSTER) {
    return {
      ok: false,
      suggestions: [],
      reason: `Amostras insuficientes: ${valid.length} coletadas, minimo ${gearCount * MIN_SAMPLES_PER_CLUSTER} para ${gearCount} marchas.`,
    };
  }
  const clusters = buildClusters([...valid].sort((a, b) => b - a), tolerance).filter(
    c => c.count >= MIN_SAMPLES_PER_CLUSTER,
  );
  if (clusters.length !== gearCount) {
    return {
      ok: false,
      suggestions: [],
      reason: `Agrupamento encontrou ${clusters.length} faixas estaveis para ${gearCount} marchas; ordem ou cobertura invalida, sugestao rejeitada.`,
    };
  }
  const suggestions: GearRatioEntry[] = clusters.map((cluster, index) => ({
    gear: index + 1,
    ratio: cluster.mean,
    source: 'learned',
    capturedAtMs: wallClockMs,
  }));
  const order = validateRatioOrder(suggestions);
  if (!order.valid) {
    return { ok: false, suggestions: [], reason: order.reason };
  }
  return { ok: true, suggestions, reason: null };
}

/** Aplica sugestao so com confirmacao e so nas marchas sem calibracao manual. */
export function applySuggestedRatios(
  ratios: ReadonlyArray<GearRatioEntry>,
  suggestions: ReadonlyArray<GearRatioEntry>,
  confirmed: boolean,
): CalibrationMutationResult {
  if (!confirmed) {
    return {
      ok: false,
      ratios: [...ratios],
      reason: 'Confirmacao exigida antes de aplicar ratios aprendidos.',
    };
  }
  const manuals = ratios.filter(item => item.source === 'manual');
  const manualGears = new Set(manuals.map(item => item.gear));
  const learned = suggestions.filter(item => !manualGears.has(item.gear));
  const next = [...manuals, ...learned].sort((a, b) => a.gear - b.gear);
  const order = validateRatioOrder(next);
  if (!order.valid) {
    return { ok: false, ratios: [...ratios], reason: order.reason };
  }
  return { ok: true, ratios: next, reason: null };
}
