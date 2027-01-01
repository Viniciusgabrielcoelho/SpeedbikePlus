/**
 * Cronômetro de arrancada — máquina de estados e interpolação pura.
 * Speedbike+ · React Native/TypeScript · app-only.
 *
 * Usa somente `TelemetrySample` (GPS do celular + telemetria BLE de leitura).
 * Nenhum comando ao módulo, nenhum sensor inventado (marcha, roda, IMU,
 * wideband). Todos os intervalos usam `tMonoMs` do contrato compartilhado.
 */

import type { TelemetrySample } from '../telemetry/contract';

export type DragMode = '0-60' | '0-100' | 'reaction';
export type RunMode = Exclude<DragMode, 'reaction'>;
export type DragPhase =
  | 'idle'
  | 'armed'
  | 'waiting'
  | 'green'
  | 'running'
  | 'finished'
  | 'cancelled';

export type DragCancelReason =
  | 'gps_degraded'
  | 'braked_before_target'
  | 'timeout'
  | 'false_start'
  | 'user_cancelled'
  | 'arm_lost';

export const DRAG_MODES: readonly DragMode[] = ['0-60', '0-100', 'reaction'];

export const CANCEL_MESSAGES: Record<DragCancelReason, string> = {
  gps_degraded: 'GPS degradado: passagem cancelada',
  braked_before_target: 'Freou antes do alvo: passagem cancelada',
  timeout: 'Tempo máximo estourado: passagem cancelada',
  false_start: 'Largada falsa antes do sinal verde: passagem inválida',
  user_cancelled: 'Passagem cancelada',
  arm_lost: 'Moto saiu do estado parado antes da largada',
};

export const DRAG_LIMITATION_TEXT = 'medição por GPS, precisão aproximada';

export interface DragPartials {
  s0to30Ms: number | null;
  s0to60Ms: number | null;
}

/** Passagem válida, única coisa que entra no histórico persistido. */
export interface DragPass {
  id: string;
  recordedAtIso: string;
  mode: DragMode;
  /** Tempo até o alvo (60/100 km/h) ou até a largada detectada em reação. */
  elapsedMs: number;
  /** Reação aproximada desde o verde até a largada detectada; null sem reação. */
  reactionMs: number | null;
  partials: DragPartials;
  maxSpeedKmh: number;
  maxRpm: number | null;
  engineTempC: number | null;
  activeMapId: number | null;
  gpsAccuracyM: number | null;
}

export interface DragCancellation {
  reason: DragCancelReason;
  atMonoMs: number;
  message: string;
}

export interface DragEngineConfig {
  stationarySpeedKmh: number;
  stationaryRpmMax: number;
  armHoldMs: number;
  maxGpsAccuracyM: number;
  maxGpsGapMs: number;
  launchSpeedKmh: number;
  launchRpmJump: number;
  launchTpsJump: number;
  launchMinRpm: number;
  brakeDropKmh: number;
  reactionWaitMinMs: number;
  reactionWaitMaxMs: number;
  timeoutMs: Record<DragMode, number>;
  targetKmh: Record<DragMode, number>;
}

export const DEFAULT_DRAG_CONFIG: DragEngineConfig = {
  stationarySpeedKmh: 2,
  stationaryRpmMax: 1500,
  armHoldMs: 1000,
  maxGpsAccuracyM: 15,
  maxGpsGapMs: 1500,
  launchSpeedKmh: 3,
  launchRpmJump: 1200,
  launchTpsJump: 20,
  launchMinRpm: 2500,
  brakeDropKmh: 5,
  reactionWaitMinMs: 1800,
  reactionWaitMaxMs: 4500,
  timeoutMs: { '0-60': 30_000, '0-100': 60_000, reaction: 30_000 },
  targetKmh: { '0-60': 60, '0-100': 100, reaction: 60 },
};

export interface DragEngineState {
  phase: DragPhase;
  mode: DragMode;
  stillSinceMonoMs: number | null;
  lastSampleMonoMs: number | null;
  lastGoodGpsMonoMs: number | null;
  armAtMonoMs: number | null;
  greenAtMonoMs: number | null;
  launchAtMonoMs: number | null;
  elapsedMs: number;
  reactionMs: number | null;
  partials: DragPartials;
  peakSpeedKmh: number;
  peakRpm: number | null;
  lastTempC: number | null;
  lastMapId: number | null;
  lastAccuracyM: number | null;
  previousSample: TelemetrySample | null;
  lastResult: DragPass | null;
  cancellation: DragCancellation | null;
}

export interface DragEngineTransition {
  state: DragEngineState;
  event:
    | 'none'
    | 'armed'
    | 'green'
    | 'launched'
    | 'finished'
    | 'cancelled';
}

const EMPTY_PARTIALS: DragPartials = { s0to30Ms: null, s0to60Ms: null };

export function createDragState(mode: DragMode = '0-60'): DragEngineState {
  return {
    phase: 'idle',
    mode,
    stillSinceMonoMs: null,
    lastSampleMonoMs: null,
    lastGoodGpsMonoMs: null,
    armAtMonoMs: null,
    greenAtMonoMs: null,
    launchAtMonoMs: null,
    elapsedMs: 0,
    reactionMs: null,
    partials: { ...EMPTY_PARTIALS },
    peakSpeedKmh: 0,
    peakRpm: null,
    lastTempC: null,
    lastMapId: null,
    lastAccuracyM: null,
    previousSample: null,
    lastResult: null,
    cancellation: null,
  };
}

function isFiniteNumber(value: number | null): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Precisão horizontal dentro do limite aceitável; null nunca vira 0. */
export function isGpsAccurate(
  sample: TelemetrySample,
  cfg: DragEngineConfig = DEFAULT_DRAG_CONFIG,
): boolean {
  return (
    isFiniteNumber(sample.gpsAccuracyM) &&
    sample.gpsAccuracyM <= cfg.maxGpsAccuracyM
  );
}

/** Moto parada: GPS preciso e ~0, sem RPM alto conflitante. */
export function isStationary(
  sample: TelemetrySample,
  cfg: DragEngineConfig = DEFAULT_DRAG_CONFIG,
): boolean {
  if (!isGpsAccurate(sample, cfg)) {
    return false;
  }
  if (
    !isFiniteNumber(sample.gpsSpeedKmh) ||
    sample.gpsSpeedKmh > cfg.stationarySpeedKmh
  ) {
    return false;
  }
  if (
    isFiniteNumber(sample.rpm) &&
    sample.rpm > cfg.stationaryRpmMax
  ) {
    return false;
  }
  return true;
}

/** Arma somente após ~1 s contínuo parado com GPS preciso. */
export function canArmDrag(
  state: DragEngineState,
  nowMonoMs: number,
  cfg: DragEngineConfig = DEFAULT_DRAG_CONFIG,
): boolean {
  if (state.phase !== 'idle') {
    return false;
  }
  if (state.stillSinceMonoMs === null || state.lastSampleMonoMs === null) {
    return false;
  }
  if (nowMonoMs - state.stillSinceMonoMs < cfg.armHoldMs) {
    return false;
  }
  if (nowMonoMs - state.lastSampleMonoMs > cfg.maxGpsGapMs) {
    return false;
  }
  return (
    isFiniteNumber(state.lastAccuracyM) &&
    state.lastAccuracyM <= cfg.maxGpsAccuracyM
  );
}

/**
 * Interpola linearmente o instante de cruzamento de `targetKmh` entre duas
 * amostras consecutiveis. Devolve null quando não há subida confirmada.
 */
export function linearCrossingMs(
  prev: TelemetrySample,
  curr: TelemetrySample,
  targetKmh: number,
): number | null {
  if (!isFiniteNumber(prev.gpsSpeedKmh) || !isFiniteNumber(curr.gpsSpeedKmh)) {
    return null;
  }
  if (curr.tMonoMs <= prev.tMonoMs) {
    return null;
  }
  if (prev.gpsSpeedKmh >= targetKmh || curr.gpsSpeedKmh < targetKmh) {
    return null;
  }
  const span = curr.gpsSpeedKmh - prev.gpsSpeedKmh;
  if (span <= 0) {
    return null;
  }
  const fraction = (targetKmh - prev.gpsSpeedKmh) / span;
  return prev.tMonoMs + fraction * (curr.tMonoMs - prev.tMonoMs);
}

/**
 * Largada detectada por GPS subindo e/ou salto de RPM/TPS.
 * Sem sensor de roda, marcha ou IMU: sinais ausentes não viram zero.
 */
export function detectLaunch(
  prev: TelemetrySample | null,
  curr: TelemetrySample,
  cfg: DragEngineConfig = DEFAULT_DRAG_CONFIG,
): boolean {
  const prevSpeed = prev?.gpsSpeedKmh ?? null;
  if (
    isFiniteNumber(curr.gpsSpeedKmh) &&
    curr.gpsSpeedKmh >= cfg.launchSpeedKmh &&
    (!isFiniteNumber(prevSpeed) || prevSpeed < cfg.launchSpeedKmh)
  ) {
    return true;
  }
  if (!prev || !isFiniteNumber(curr.rpm) || curr.rpm < cfg.launchMinRpm) {
    return false;
  }
  const rpmJump =
    isFiniteNumber(prev.rpm) && isFiniteNumber(curr.rpm)
      ? curr.rpm - prev.rpm
      : 0;
  const tpsJump =
    isFiniteNumber(prev.tpsPct) && isFiniteNumber(curr.tpsPct)
      ? curr.tpsPct - prev.tpsPct
      : 0;
  return (
    rpmJump >= cfg.launchRpmJump || tpsJump >= cfg.launchTpsJump
  );
}

function hasGpsOutage(
  state: DragEngineState,
  nowMonoMs: number,
  cfg: DragEngineConfig,
): boolean {
  return (
    state.lastGoodGpsMonoMs === null ||
    nowMonoMs - state.lastGoodGpsMonoMs > cfg.maxGpsGapMs
  );
}

function cancelState(
  state: DragEngineState,
  reason: DragCancelReason,
  atMonoMs: number,
): DragEngineState {
  return {
    ...state,
    phase: 'cancelled',
    lastResult: null,
    cancellation: {
      reason,
      atMonoMs,
      message: CANCEL_MESSAGES[reason],
    },
    previousSample: null,
  };
}

function captureSampleFields(
  state: DragEngineState,
  sample: TelemetrySample,
): DragEngineState {
  return {
    ...state,
    lastSampleMonoMs: sample.tMonoMs,
    lastGoodGpsMonoMs: isFiniteNumber(sample.gpsSpeedKmh)
      ? sample.tMonoMs
      : state.lastGoodGpsMonoMs,
    peakSpeedKmh: isFiniteNumber(sample.gpsSpeedKmh)
      ? Math.max(state.peakSpeedKmh, sample.gpsSpeedKmh)
      : state.peakSpeedKmh,
    peakRpm:
      isFiniteNumber(sample.rpm)
        ? Math.max(state.peakRpm ?? 0, sample.rpm)
        : state.peakRpm,
    lastTempC: isFiniteNumber(sample.engineTempC)
      ? sample.engineTempC
      : state.lastTempC,
    lastMapId: isFiniteNumber(sample.activeMapId)
      ? sample.activeMapId
      : state.lastMapId,
    lastAccuracyM: isFiniteNumber(sample.gpsAccuracyM)
      ? sample.gpsAccuracyM
      : state.lastAccuracyM,
  };
}

function makePass(
  state: DragEngineState,
  elapsedMs: number,
  id: string,
  recordedAtIso: string,
): DragPass {
  return {
    id,
    recordedAtIso,
    mode: state.mode,
    elapsedMs,
    reactionMs: state.reactionMs,
    partials: { ...state.partials },
    maxSpeedKmh: state.peakSpeedKmh,
    maxRpm: state.peakRpm,
    engineTempC: state.lastTempC,
    activeMapId: state.lastMapId,
    gpsAccuracyM: state.lastAccuracyM,
  };
}

/** Troca o modo somente quando nenhuma passagem está em andamento. */
export function setDragMode(
  state: DragEngineState,
  mode: DragMode,
): DragEngineState {
  if (
    state.phase === 'armed' ||
    state.phase === 'waiting' ||
    state.phase === 'green' ||
    state.phase === 'running'
  ) {
    return state;
  }
  return createDragState(mode);
}

/** RandomWait vem de fora para manter a máquina pura e determinística. */
export function armDrag(
  state: DragEngineState,
  nowMonoMs: number,
  randomWaitMs: number,
  cfg: DragEngineConfig = DEFAULT_DRAG_CONFIG,
): DragEngineState {
  if (!canArmDrag(state, nowMonoMs, cfg)) {
    return state;
  }
  const waitMs = Math.min(
    cfg.reactionWaitMaxMs,
    Math.max(cfg.reactionWaitMinMs, randomWaitMs),
  );
  return {
    ...createDragState(state.mode),
    phase: state.mode === 'reaction' ? 'waiting' : 'armed',
    stillSinceMonoMs: state.stillSinceMonoMs,
    lastSampleMonoMs: state.lastSampleMonoMs,
    lastGoodGpsMonoMs: state.lastGoodGpsMonoMs,
    lastTempC: state.lastTempC,
    lastMapId: state.lastMapId,
    lastAccuracyM: state.lastAccuracyM,
    armAtMonoMs: nowMonoMs,
    greenAtMonoMs: state.mode === 'reaction' ? nowMonoMs + waitMs : null,
  };
}

/** Avança a máquina com uma amostra do fluxo único de telemetria. */
export function advanceDrag(
  state: DragEngineState,
  sample: TelemetrySample,
  cfg: DragEngineConfig = DEFAULT_DRAG_CONFIG,
  makePassMeta: () => { id: string; recordedAtIso: string } = () => ({
    id: '',
    recordedAtIso: '',
  }),
): DragEngineTransition {
  const now = sample.tMonoMs;
  if (
    !Number.isFinite(now) ||
    (state.lastSampleMonoMs !== null && now < state.lastSampleMonoMs)
  ) {
    return { state, event: 'none' };
  }

  if (
    state.phase === 'finished' ||
    state.phase === 'cancelled'
  ) {
    return { state, event: 'none' };
  }

  const base = captureSampleFields(state, sample);
  const prev = base.previousSample;
  let next: DragEngineState = { ...base, previousSample: sample };
  let event: DragEngineTransition['event'] = 'none';

  if (next.phase === 'idle') {
    next.stillSinceMonoMs = isStationary(sample, cfg)
      ? (next.stillSinceMonoMs ?? now)
      : null;
    return { state: next, event };
  }

  // Qualquer perda de precisão ou de fix GPS invalida a tentativa.
  if (!isGpsAccurate(sample, cfg) || hasGpsOutage(next, now, cfg)) {
    return {
      state: cancelState(next, 'gps_degraded', now),
      event: 'cancelled',
    };
  }

  if (next.phase === 'armed') {
    if (isArmLost(prev, sample, cfg)) {
      return {
        state: cancelState(next, 'arm_lost', now),
        event: 'cancelled',
      };
    }
    if (detectLaunch(prev, sample, cfg)) {
      next = { ...next, phase: 'running', launchAtMonoMs: now };
      event = 'launched';
    }
    return { state: next, event };
  }

  if (next.phase === 'waiting') {
    if (
      detectLaunch(prev, sample, cfg) ||
      (isFiniteNumber(sample.gpsSpeedKmh) &&
        sample.gpsSpeedKmh > cfg.stationarySpeedKmh)
    ) {
      return {
        state: cancelState(next, 'false_start', now),
        event: 'cancelled',
      };
    }
    if (next.greenAtMonoMs !== null && now >= next.greenAtMonoMs) {
      next = { ...next, phase: 'green' };
      event = 'green';
    }
    return { state: next, event };
  }

  if (next.phase === 'green') {
    if (detectLaunch(prev, sample, cfg)) {
      next = {
        ...next,
        phase: 'running',
        launchAtMonoMs: now,
        reactionMs:
          next.greenAtMonoMs !== null ? now - next.greenAtMonoMs : null,
      };
      event = 'launched';
      return { state: next, event };
    }
    if (
      next.greenAtMonoMs !== null &&
      now - next.greenAtMonoMs > cfg.timeoutMs.reaction
    ) {
      return {
        state: cancelState(next, 'timeout', now),
        event: 'cancelled',
      };
    }
    return { state: next, event };
  }

  // phase === 'running'
  const launchAt = next.launchAtMonoMs ?? now;
  next.elapsedMs = Math.max(0, now - launchAt);
  next.partials = updatePartials(next.partials, prev, sample, launchAt);

  if (prev) {
    const targetMs = linearCrossingMs(
      prev,
      sample,
      cfg.targetKmh[next.mode],
    );
    if (targetMs !== null && targetMs >= launchAt) {
      const meta = makePassMeta();
      const pass = makePass(next, targetMs - launchAt, meta.id, meta.recordedAtIso);
      return {
        state: { ...next, phase: 'finished', elapsedMs: pass.elapsedMs, lastResult: pass, previousSample: null },
        event: 'finished',
      };
    }
  }

  if (
    isFiniteNumber(sample.gpsSpeedKmh) &&
    sample.gpsSpeedKmh <= next.peakSpeedKmh - cfg.brakeDropKmh &&
    sample.gpsSpeedKmh < cfg.targetKmh[next.mode] - 10
  ) {
    return {
      state: cancelState(next, 'braked_before_target', now),
      event: 'cancelled',
    };
  }

  if (next.elapsedMs > cfg.timeoutMs[next.mode]) {
    return {
      state: cancelState(next, 'timeout', now),
      event: 'cancelled',
    };
  }

  return { state: next, event };
}

/** Enquanto arma sem largada, GPS acima do limiar sem salto de RPM/TPS é perda de condição. */
function isArmLost(
  prev: TelemetrySample | null,
  sample: TelemetrySample,
  cfg: DragEngineConfig,
): boolean {
  return (
    isFiniteNumber(sample.gpsSpeedKmh) &&
    sample.gpsSpeedKmh > cfg.launchSpeedKmh &&
    !detectLaunch(prev, sample, cfg)
  );
}

function updatePartials(
  partials: DragPartials,
  prev: TelemetrySample | null,
  curr: TelemetrySample,
  launchAt: number,
): DragPartials {
  if (!prev) {
    return partials;
  }
  const next = { ...partials };
  if (next.s0to30Ms === null) {
    const crossing = linearCrossingMs(prev, curr, 30);
    if (crossing !== null && crossing >= launchAt) {
      next.s0to30Ms = crossing - launchAt;
    }
  }
  if (next.s0to60Ms === null) {
    const crossing = linearCrossingMs(prev, curr, 60);
    if (crossing !== null && crossing >= launchAt) {
      next.s0to60Ms = crossing - launchAt;
    }
  }
  return next;
}

/**
 * Avança por tempo sem nova amostra (timers de verde/timeout/perda de GPS).
 * Nunca cria leitura nem tempo: só cancela ou muda sinal.
 */
export function tickDrag(
  state: DragEngineState,
  nowMonoMs: number,
  cfg: DragEngineConfig = DEFAULT_DRAG_CONFIG,
): DragEngineTransition {
  if (
    state.phase === 'idle' ||
    state.phase === 'finished' ||
    state.phase === 'cancelled'
  ) {
    if (
      state.phase === 'idle' &&
      state.lastSampleMonoMs !== null &&
      nowMonoMs - state.lastSampleMonoMs > cfg.maxGpsGapMs
    ) {
      return {
        state: { ...state, stillSinceMonoMs: null },
        event: 'none',
      };
    }
    return { state, event: 'none' };
  }

  if (state.lastSampleMonoMs !== null && nowMonoMs - state.lastSampleMonoMs > cfg.maxGpsGapMs * 2) {
    return {
      state: cancelState(state, 'gps_degraded', nowMonoMs),
      event: 'cancelled',
    };
  }

  if (state.phase === 'waiting' && state.greenAtMonoMs !== null && nowMonoMs >= state.greenAtMonoMs) {
    return { state: { ...state, phase: 'green' }, event: 'green' };
  }

  if (state.phase === 'green' && state.greenAtMonoMs !== null) {
    if (nowMonoMs - state.greenAtMonoMs > cfg.timeoutMs.reaction) {
      return {
        state: cancelState(state, 'timeout', nowMonoMs),
        event: 'cancelled',
      };
    }
  }

  if (state.phase === 'running' && state.launchAtMonoMs !== null) {
    if (nowMonoMs - state.launchAtMonoMs > cfg.timeoutMs[state.mode]) {
      return {
        state: cancelState(state, 'timeout', nowMonoMs),
        event: 'cancelled',
      };
    }
  }

  return { state, event: 'none' };
}

/** Cancele rápido pelo usuário; cancelamento nunca vira passagem válida. */
export function cancelDrag(
  state: DragEngineState,
  nowMonoMs: number,
): DragEngineState {
  if (
    state.phase === 'idle' ||
    state.phase === 'finished' ||
    state.phase === 'cancelled'
  ) {
    return state;
  }
  return cancelState(state, 'user_cancelled', nowMonoMs);
}

/** Tempo vivo exibido na UI, derivado só de relógio monotônico. */
export function liveDragElapsedMs(
  state: DragEngineState,
  nowMonoMs: number,
): number {
  if (state.phase !== 'running' || state.launchAtMonoMs === null) {
    return 0;
  }
  return Math.max(0, Math.min(nowMonoMs, state.lastSampleMonoMs ?? nowMonoMs) - state.launchAtMonoMs);
}
