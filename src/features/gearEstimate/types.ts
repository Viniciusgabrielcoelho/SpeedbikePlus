/**
 * Tipos do recurso app-only "Marcha Estimada" do Speedbike+.
 * Nenhum tipo aqui envia comando ao modulo nem depende de navegacao ou BLE.
 */

import type { GearConfidence } from './evaluator';

/** Origen do ratio de uma marcha: calibracao manual tem prioridade sobre aprendizado. */
export type RatioSource = 'manual' | 'learned';

export interface GearRatioEntry {
  gear: number;
  /** Relacao rpm / km/h desta marcha. */
  ratio: number;
  source: RatioSource;
  /** Instante da captura em `Date.now()` (parede), nao `tMonoMs`. */
  capturedAtMs: number | null;
}

export interface MaxSpeedRecord {
  gear: number;
  speedKmh: number;
  /** Data/hora da marca em `Date.now()`. */
  recordedAtMs: number;
  gpsAccuracyM: number;
}

export interface ShiftLightState {
  active: boolean;
  limitRpm: number;
}

/** Estado persistido, versionado, por modulo/moto (`moduleId`). */
export interface GearEstimatePersisted {
  version: number;
  moduleId: string;
  savedAtMs: number;
  gearCount: number;
  defaultShiftRpm: number;
  shiftRpmByGear: Record<number, number>;
  ratios: GearRatioEntry[];
  maxSpeedByGear: Record<number, MaxSpeedRecord>;
  /** Ratios brutos validos usados para sugestao por agrupamento. */
  learningSamples: number[];
}

/** Estado interno do avaliador (nao exposto a UI). */
export interface StabilityTracker {
  startedAtMs: number | null;
  lastAtMs: number | null;
  meanRatio: number;
  count: number;
}

export interface GearEvaluatorState {
  candidateGear: number | null;
  candidateSinceMs: number | null;
  lastRatio: number | null;
  lastSampleAtMs: number | null;
  stability: StabilityTracker;
  rejectionReason: string | null;
}

/** Vista unica entregue a UI pelo hook; a UI nao conhece calculo interno. */
export interface GearEstimateView {
  moduleId: string;
  gear: number | null;
  gearDisplay: string;
  confidence: GearConfidence;
  shiftLight: ShiftLightState | null;
  maxSpeedByGear: Record<number, MaxSpeedRecord>;
  ratios: GearRatioEntry[];
  suggestedRatios: GearRatioEntry[];
  gearCount: number;
  defaultShiftRpm: number;
  shiftRpmByGear: Record<number, number>;
  learningSampleCount: number;
  rejectionReason: string | null;
}
