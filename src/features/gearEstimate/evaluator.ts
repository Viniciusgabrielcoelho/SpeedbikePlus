/**
 * Avaliador puro de marcha estimada, luz de troca e velocidade maxima.
 * Apenas le `TelemetrySample`; nunca envia comando, nunca inventa marcha/neutro.
 */

import {
  finiteInRange,
  UNKNOWN_VALUE,
  type TelemetrySample,
} from '../telemetry/contract';
import type {
  GearEvaluatorState,
  GearRatioEntry,
  MaxSpeedRecord,
  ShiftLightState,
  StabilityTracker,
} from './types';

export type GearConfidence = 'high' | 'low' | 'unknown';

/** Tolerancia relativa de ±8% para casar ratio com marcha calibrada. */
export const RATIO_TOLERANCE = 0.08;
/** Debounce de estabilidade da estimativa (300-500 ms). */
export const GEAR_DEBOUNCE_MS = 400;
/** Janela de leitura estavel exigida para aprendizado e confianca alta. */
export const STABLE_WINDOW_MS = 1000;
/** Desvio maximo dentro da janela estavel. */
export const STABLE_RATIO_BAND = 0.08;
/** Limite de tempo sem amostra antes de descartar a janela estavel. */
export const STABLE_GAP_MS = 600;
/** Variacao relativa entre amostras que indica troca, embreagem ou patinagem. */
export const RATIO_JUMP_LIMIT = 0.25;
/** Minimos para aprendizado e captura manual. */
export const MIN_LEARN_SPEED_KMH = 20;
export const MIN_LEARN_RPM = 2000;
export const MAX_GPS_ACCURACY_M = 15;
/** Minimos para estimativa em tempo real (abaixo disso, sem confianca). */
export const MIN_EVAL_SPEED_KMH = 5;
export const MIN_EVAL_RPM = 1200;
export const DEFAULT_GEAR_COUNT = 5;
export const DEFAULT_SHIFT_RPM = 9000;
export const MAX_GEAR_COUNT = 9;
export const MIN_RATIO = 5;
export const MAX_RATIO = 400;

export interface RatioCheck {
  ok: boolean;
  ratio: number | null;
  reason: string | null;
}

export interface GearEvaluationConfig {
  ratios: ReadonlyArray<GearRatioEntry>;
  shiftRpmByGear: Readonly<Record<number, number>>;
  defaultShiftRpm: number;
  debounceMs?: number;
  stableWindowMs?: number;
}

export interface GearEvaluatorResult {
  state: GearEvaluatorState;
  gear: number | null;
  gearDisplay: string;
  confidence: GearConfidence;
  ratio: number | null;
  shiftLight: ShiftLightState | null;
  rejectionReason: string | null;
}

export function createEvaluatorState(): GearEvaluatorState {
  return {
    candidateGear: null,
    candidateSinceMs: null,
    lastRatio: null,
    lastSampleAtMs: null,
    stability: createStabilityTracker(),
    rejectionReason: null,
  };
}

export function createStabilityTracker(): StabilityTracker {
  return {
    startedAtMs: null,
    lastAtMs: null,
    meanRatio: 0,
    count: 0,
  };
}

/** `rpm / km/h`, validado contra faixa fisica plausivel. */
export function computeRatio(sample: TelemetrySample): number | null {
  const rpm = finiteInRange(sample.rpm, 0, 30_000);
  const speed = finiteInRange(sample.gpsSpeedKmh, 0, 600);
  if (rpm === null || speed === null || speed <= 0 || rpm <= 0) {
    return null;
  }
  const ratio = rpm / speed;
  return finiteInRange(ratio, MIN_RATIO, MAX_RATIO);
}

/** Valida amostra para aprendizado/captura manual (>20 km/h, >2000 rpm, GPS <=15 m). */
export function checkLearnableSample(sample: TelemetrySample): RatioCheck {
  const rpm = finiteInRange(sample.rpm, 0, 30_000);
  if (rpm === null || rpm <= MIN_LEARN_RPM) {
    return {
      ok: false,
      ratio: null,
      reason: `RPM deve ser maior que ${MIN_LEARN_RPM} para aprender ou calibrar.`,
    };
  }
  const speed = finiteInRange(sample.gpsSpeedKmh, 0, 600);
  if (speed === null || speed <= MIN_LEARN_SPEED_KMH) {
    return {
      ok: false,
      ratio: null,
      reason: `Velocidade GPS deve ser maior que ${MIN_LEARN_SPEED_KMH} km/h.`,
    };
  }
  const accuracy = finiteInRange(sample.gpsAccuracyM, 0, 10_000);
  if (accuracy === null || accuracy > MAX_GPS_ACCURACY_M) {
    return {
      ok: false,
      ratio: null,
      reason: `GPS precisa ter precisao <= ${MAX_GPS_ACCURACY_M} m.`,
    };
  }
  const ratio = computeRatio(sample);
  if (ratio === null) {
    return {
      ok: false,
      ratio: null,
      reason: 'Ratio rpm/km/h fora da faixa plausivel.',
    };
  }
  return { ok: true, ratio, reason: null };
}

/** Valida amostra para estimativa em tempo real. */
export function checkEvaluableSample(sample: TelemetrySample): RatioCheck {
  const accuracy = finiteInRange(sample.gpsAccuracyM, 0, 10_000);
  if (accuracy === null || accuracy > MAX_GPS_ACCURACY_M) {
    return {
      ok: false,
      ratio: null,
      reason: 'GPS sem precisao suficiente para estimar marcha.',
    };
  }
  const rpm = finiteInRange(sample.rpm, 0, 30_000);
  if (rpm === null || rpm < MIN_EVAL_RPM) {
    return {
      ok: false,
      ratio: null,
      reason: 'RPM insuficiente ou ausente para estimar marcha.',
    };
  }
  const speed = finiteInRange(sample.gpsSpeedKmh, 0, 600);
  if (speed === null || speed < MIN_EVAL_SPEED_KMH) {
    return {
      ok: false,
      ratio: null,
      reason: 'Velocidade GPS insuficiente ou ausente para estimar marcha.',
    };
  }
  const ratio = computeRatio(sample);
  if (ratio === null) {
    return {
      ok: false,
      ratio: null,
      reason: 'Ratio rpm/km/h fora da faixa plausivel.',
    };
  }
  return { ok: true, ratio, reason: null };
}

/** Atualiza media movel da janela estavel; reseta se ratio ou tempo quebrarem. */
export function updateStabilityTracker(
  tracker: StabilityTracker,
  ratio: number,
  tMonoMs: number,
  band = STABLE_RATIO_BAND,
  gapMs = STABLE_GAP_MS,
): StabilityTracker {
  const hasTime = Number.isFinite(tMonoMs) && tMonoMs >= 0;
  if (!hasTime) {
    return createStabilityTracker();
  }
  const broken =
    tracker.startedAtMs === null ||
    tracker.lastAtMs === null ||
    tracker.count === 0 ||
    tMonoMs < tracker.lastAtMs ||
    tMonoMs - tracker.lastAtMs > gapMs ||
    tracker.meanRatio <= 0 ||
    Math.abs(ratio - tracker.meanRatio) / tracker.meanRatio > band;

  if (broken) {
    return {
      startedAtMs: tMonoMs,
      lastAtMs: tMonoMs,
      meanRatio: ratio,
      count: 1,
    };
  }
  const count = tracker.count + 1;
  return {
    startedAtMs: tracker.startedAtMs,
    lastAtMs: tMonoMs,
    meanRatio: tracker.meanRatio + (ratio - tracker.meanRatio) / count,
    count,
  };
}

export function isStableTracker(
  tracker: StabilityTracker,
  tMonoMs: number,
  windowMs = STABLE_WINDOW_MS,
): boolean {
  return (
    tracker.startedAtMs !== null &&
    tracker.lastAtMs !== null &&
    tracker.count >= 2 &&
    tMonoMs - tracker.startedAtMs >= windowMs &&
    tMonoMs - tracker.lastAtMs <= STABLE_GAP_MS
  );
}

/** Ratios estritamente decrescentes da 1a para a ultima marcha, com motivo explicito. */
export function validateRatioOrder(
  entries: ReadonlyArray<Pick<GearRatioEntry, 'gear' | 'ratio'>>,
): { valid: boolean; reason: string | null } {
  const seen = new Set<number>();
  for (const entry of entries) {
    if (
      !Number.isInteger(entry.gear) ||
      entry.gear < 1 ||
      entry.gear > MAX_GEAR_COUNT
    ) {
      return {
        valid: false,
        reason: `Marcha invalida: ${String(entry.gear)} (esperado 1..${MAX_GEAR_COUNT}).`,
      };
    }
    if (seen.has(entry.gear)) {
      return {
        valid: false,
        reason: `Marcha ${entry.gear} duplicada na calibracao.`,
      };
    }
    seen.add(entry.gear);
    if (finiteInRange(entry.ratio, MIN_RATIO, MAX_RATIO) === null) {
      return {
        valid: false,
        reason: `Ratio da marcha ${entry.gear} fora da faixa ${MIN_RATIO}..${MAX_RATIO}.`,
      };
    }
  }
  const ordered = [...entries].sort((a, b) => a.gear - b.gear);
  for (let i = 1; i < ordered.length; i += 1) {
    const prev = ordered[i - 1];
    const curr = ordered[i];
    if (curr.ratio >= prev.ratio) {
      return {
        valid: false,
        reason: `Ordem invalida: ratio da marcha ${curr.gear} (${curr.ratio.toFixed(2)}) deve ser menor que o da marcha ${prev.gear} (${prev.ratio.toFixed(2)}).`,
      };
    }
  }
  return { valid: true, reason: null };
}

interface GearMatch {
  gear: number;
  error: number;
}

/** Casamento dentro da tolerancia; ambiguidade entre marchas e rejeitada. */
export function matchGearRatio(
  ratio: number,
  ratios: ReadonlyArray<GearRatioEntry>,
  tolerance = RATIO_TOLERANCE,
): { gear: number | null; ambiguous: boolean; reason: string | null } {
  if (ratios.length === 0) {
    return { gear: null, ambiguous: false, reason: 'Nenhuma marcha calibrada.' };
  }
  const matches: GearMatch[] = [];
  for (const entry of ratios) {
    if (entry.ratio <= 0) {
      continue;
    }
    const error = Math.abs(ratio - entry.ratio) / entry.ratio;
    if (error <= tolerance) {
      matches.push({ gear: entry.gear, error });
    }
  }
  if (matches.length === 0) {
    return {
      gear: null,
      ambiguous: false,
      reason: 'Ratio fora da tolerancia das marchas calibradas (embreagem, troca ou patinagem).',
    };
  }
  matches.sort((a, b) => a.error - b.error);
  if (matches.length > 1) {
    const gears = matches.map(m => m.gear).join(', ');
    return {
      gear: null,
      ambiguous: true,
      reason: `Ambiguidade entre marchas ${gears}: tolerancias se sobrepoem.`,
    };
  }
  return { gear: matches[0].gear, ambiguous: false, reason: null };
}

/** Evalua uma amostra; estado puro e imutavel, sem efeitos na UI. */
export function evaluateGearSample(
  sample: TelemetrySample,
  config: GearEvaluationConfig,
  state: GearEvaluatorState = createEvaluatorState(),
): GearEvaluatorResult {
  const debounceMs = config.debounceMs ?? GEAR_DEBOUNCE_MS;
  const stableWindowMs = config.stableWindowMs ?? STABLE_WINDOW_MS;
  const check = checkEvaluableSample(sample);
  const invalid = (reason: string): GearEvaluatorResult => ({
    state: {
      ...createEvaluatorState(),
      rejectionReason: reason,
    },
    gear: null,
    gearDisplay: UNKNOWN_VALUE,
    confidence: 'unknown',
    ratio: null,
    shiftLight: null,
    rejectionReason: reason,
  });

  if (!check.ok || check.ratio === null) {
    return invalid(check.reason ?? 'Amostra invalida.');
  }
  const ratio = check.ratio;
  const rpm = sample.rpm as number;
  const tMonoMs = sample.tMonoMs;

  // Troca, embreagem ou patinagem: salto brusco de ratio invalida a janela.
  if (
    state.lastRatio !== null &&
    state.lastSampleAtMs !== null &&
    tMonoMs >= state.lastSampleAtMs &&
    tMonoMs - state.lastSampleAtMs <= STABLE_GAP_MS &&
    Math.abs(ratio - state.lastRatio) / state.lastRatio > RATIO_JUMP_LIMIT
  ) {
    return invalid(
      'Troca de marcha, embreagem ou patinagem detectada pela variacao brusca do ratio.',
    );
  }

  const stability = updateStabilityTracker(state.stability, ratio, tMonoMs);
  const match = matchGearRatio(ratio, config.ratios);
  if (match.gear === null) {
    return invalid(
      match.reason ?? 'Nenhuma marcha corresponde ao ratio atual.',
    );
  }

  const candidateSinceMs =
    state.candidateGear === match.gear && state.candidateSinceMs !== null
      ? state.candidateSinceMs
      : tMonoMs;
  const heldMs = tMonoMs - candidateSinceMs;
  const nextState: GearEvaluatorState = {
    candidateGear: match.gear,
    candidateSinceMs,
    lastRatio: ratio,
    lastSampleAtMs: tMonoMs,
    stability,
    rejectionReason: null,
  };

  if (heldMs < debounceMs) {
    return {
      state: nextState,
      gear: null,
      gearDisplay: UNKNOWN_VALUE,
      confidence: 'unknown',
      ratio,
      shiftLight: null,
      rejectionReason: 'Aguardando debounce da marcha candidata.',
    };
  }

  const strong =
    isStableTracker(stability, tMonoMs, stableWindowMs) &&
    rpm >= MIN_LEARN_RPM &&
    check.ratio !== null;
  const confidence: GearConfidence = strong ? 'high' : 'low';
  const shiftLight =
    confidence === 'high'
      ? computeShiftLight(match.gear, rpm, config.shiftRpmByGear, config.defaultShiftRpm)
      : null;

  return {
    state: nextState,
    gear: match.gear,
    gearDisplay: String(match.gear),
    confidence,
    ratio,
    shiftLight,
    rejectionReason: null,
  };
}

/** Luz de troca apenas quando ha marcha conhecida e confianca alta. */
export function computeShiftLight(
  gear: number | null,
  rpm: number | null,
  shiftRpmByGear: Readonly<Record<number, number>> = {},
  defaultShiftRpm = DEFAULT_SHIFT_RPM,
): ShiftLightState | null {
  if (gear === null || !Number.isInteger(gear) || gear < 1) {
    return null;
  }
  const safeDefault = finiteInRange(defaultShiftRpm, 1000, 30_000) ?? DEFAULT_SHIFT_RPM;
  const configured = finiteInRange(shiftRpmByGear[gear], 1000, 30_000);
  const limitRpm = configured ?? safeDefault;
  const safeRpm = finiteInRange(rpm, 0, 30_000);
  if (safeRpm === null) {
    return null;
  }
  return { active: safeRpm >= limitRpm, limitRpm };
}

/** Registra maxima por marcha so com confianca alta e GPS valido. */
export function recordMaxSpeed(
  current: Readonly<Record<number, MaxSpeedRecord>>,
  gear: number | null,
  confidence: GearConfidence,
  sample: TelemetrySample,
  wallClockMs: number,
): Record<number, MaxSpeedRecord> {
  if (gear === null || confidence !== 'high') {
    return { ...current };
  }
  const speed = finiteInRange(sample.gpsSpeedKmh, 0, 600);
  const accuracy = finiteInRange(sample.gpsAccuracyM, 0, 10_000);
  if (
    speed === null ||
    speed <= 0 ||
    accuracy === null ||
    accuracy > MAX_GPS_ACCURACY_M ||
    !Number.isFinite(wallClockMs)
  ) {
    return { ...current };
  }
  const previous = current[gear];
  if (previous && speed <= previous.speedKmh) {
    return { ...current };
  }
  return {
    ...current,
    [gear]: {
      gear,
      speedKmh: speed,
      recordedAtMs: wallClockMs,
      gpsAccuracyM: accuracy,
    },
  };
}

export function formatConfidence(confidence: GearConfidence): string {
  if (confidence === 'high') {
    return 'Alta';
  }
  if (confidence === 'low') {
    return 'Baixa';
  }
  return 'Desconhecida';
}
