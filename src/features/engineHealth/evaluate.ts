/**
 * Avaliador puro da função 3 (Saúde do Motor).
 * Recebe `TelemetrySample` + limites e devolve novo estado, alertas emitidos,
 * deltas de eventos e snapshot. Sem efeitos colaterais, sem BLE e sem timers:
 * todo tempo vem de `sample.tMonoMs`. Nenhum valor ausente é inventado.
 */

import type { TelemetrySample } from '../telemetry/contract';
import {
  ENGINE_HEALTH_TUNING,
  type EngineHealthLimits,
} from './limits';
import type {
  EngineAlertCandidate,
  EngineChannel,
  EngineEventUpdate,
  EngineHealthEvent,
  EngineHealthSnapshot,
  EngineState,
  EventDelta,
  HealthLevel,
  SensorEventUpdate,
  SensorSuspicionEvent,
  SensorSuspicionKind,
} from './types';

const CHANNELS: readonly EngineChannel[] = [
  'temperature',
  'duty',
  'batteryLow',
  'batteryOver',
];

const CHANNEL_UNIT: Record<EngineChannel, '%' | '°C' | 'V'> = {
  temperature: '°C',
  duty: '%',
  batteryLow: 'V',
  batteryOver: 'V',
};

const SENSOR_KINDS: readonly SensorSuspicionKind[] = [
  'tpsOutOfRange',
  'tpsStuck',
  'tpsImplausibleJump',
  'tempImpossible',
  'voltageImpossible',
];

interface ChannelState {
  level: HealthLevel;
  /** Início do tempo sustentado no nível atual fora de 'ok'. */
  pendingSinceMs: number | null;
  /** Cooldown: último instante em que este canal emitiu alerta. */
  lastEmitAtMs: number | null;
  activeEventId: string | null;
}

export interface EngineHealthEvaluatorState {
  seq: number;
  lastSampleAtMs: number | null;
  channels: Record<EngineChannel, ChannelState>;
  engineState: EngineState;
  runningSinceMs: number | null;
  rpmWindow: { min: number; max: number; sinceMs: number | null };
  lastVoltage: number | null;
  prevTps: number | null;
  prevTpsDelta: number;
  prevTpsDeltaAtMs: number | null;
  stuckTps: number | null;
  stuckSinceMs: number | null;
  stuckRpmMin: number | null;
  stuckRpmMax: number | null;
  jumpActiveUntilMs: number | null;
  sensorOpen: Partial<
    Record<SensorSuspicionKind, { id: string; startMs: number }>
  >;
}

export interface EvaluationResult {
  state: EngineHealthEvaluatorState;
  emitted: EngineAlertCandidate[];
  events: EventDelta<EngineHealthEvent, EngineEventUpdate>[];
  sensorEvents: EventDelta<SensorSuspicionEvent, SensorEventUpdate>[];
  snapshot: EngineHealthSnapshot;
}

function freshChannel(): ChannelState {
  return {
    level: 'ok',
    pendingSinceMs: null,
    lastEmitAtMs: null,
    activeEventId: null,
  };
}

export function createEngineHealthState(): EngineHealthEvaluatorState {
  return {
    seq: 0,
    lastSampleAtMs: null,
    channels: {
      temperature: freshChannel(),
      duty: freshChannel(),
      batteryLow: freshChannel(),
      batteryOver: freshChannel(),
    },
    engineState: 'unknown',
    runningSinceMs: null,
    rpmWindow: { min: Number.POSITIVE_INFINITY, max: 0, sinceMs: null },
    lastVoltage: null,
    prevTps: null,
    prevTpsDelta: 0,
    prevTpsDeltaAtMs: null,
    stuckTps: null,
    stuckSinceMs: null,
    stuckRpmMin: null,
    stuckRpmMax: null,
    jumpActiveUntilMs: null,
    sensorOpen: {},
  };
}

/**
 * Duty cycle do injetor em %. Fórmula geral:
 *   injectionMs * rpm * injectionsPerRev / 600
 * Com injectionsPerRev = 0.5 (4T, uma injeção por ciclo de 2 voltas):
 *   injectionMs * rpm / 1200.
 * Devolve null se falta leitura ou se o resultado é fisicamente impossível.
 */
export function computeDutyCyclePct(
  injectionMs: number | null,
  rpm: number | null,
  injectionsPerRev: number = ENGINE_HEALTH_TUNING.injectionsPerRev,
): number | null {
  if (
    injectionMs === null ||
    rpm === null ||
    !Number.isFinite(injectionMs) ||
    !Number.isFinite(rpm) ||
    injectionMs < 0 ||
    rpm < 0 ||
    !Number.isFinite(injectionsPerRev) ||
    injectionsPerRev <= 0
  ) {
    return null;
  }
  const duty = (injectionMs * rpm * injectionsPerRev) / 600;
  if (Number.isFinite(duty) && duty <= 100) {
    return duty;
  }
  return null;
}

function hysteresisHighLevel(
  value: number,
  prev: HealthLevel,
  warnOn: number,
  dangerOn: number,
  warnOff: number,
  dangerOff: number,
  strict: boolean,
): HealthLevel {
  const aboveWarn = strict ? value > warnOn : value >= warnOn;
  const aboveDanger = strict ? value > dangerOn : value >= dangerOn;
  if (prev === 'danger') {
    if (value < dangerOff) {
      return aboveWarn ? 'warning' : 'ok';
    }
    return 'danger';
  }
  if (prev === 'warning') {
    if (aboveDanger) return 'danger';
    if (value < warnOff) return 'ok';
    return 'warning';
  }
  if (aboveDanger) return 'danger';
  if (aboveWarn) return 'warning';
  return 'ok';
}

function hysteresisLowLevel(
  value: number,
  prev: HealthLevel,
  warnOn: number,
  dangerOn: number,
  warnOff: number,
  dangerOff: number,
): HealthLevel {
  if (prev === 'danger') {
    if (value > dangerOff) {
      return value <= warnOff ? 'warning' : 'ok';
    }
    return 'danger';
  }
  if (prev === 'warning') {
    if (value < dangerOn) return 'danger';
    if (value > warnOff) return 'ok';
    return 'warning';
  }
  if (value < dangerOn) return 'danger';
  if (value < warnOn) return 'warning';
  return 'ok';
}

function buildCandidate(
  channel: EngineChannel,
  severity: 'warning' | 'danger',
  value: number,
  limits: EngineHealthLimits,
  sample: TelemetrySample,
): EngineAlertCandidate {
  const v = CHANNEL_UNIT[channel] === '%'
    ? `${Math.round(value)}%`
    : channel === 'temperature'
      ? `${Math.round(value)} °C`
      : `${value.toFixed(1)} V`;

  switch (channel) {
    case 'temperature':
      return {
        channel,
        severity,
        value,
        alert: {
          kind: 'temperature',
          severity,
          message: `Motor a ${v}`,
        },
        historyTitle:
          severity === 'danger'
            ? 'Superaquecimento do motor'
            : 'Temperatura alta do motor',
        historyDescription: `${v} · limite ${limits.tempWarningC} °C (ajustável)`,
      };
    case 'duty':
      return {
        channel,
        severity,
        value,
        alert: {
          kind: 'duty',
          severity,
          message: `Injetor a ${v} de duty cycle`,
        },
        historyTitle:
          severity === 'danger'
            ? 'Duty cycle crítico do injetor'
            : 'Duty cycle alto do injetor',
        historyDescription: `${v} · limite ${limits.dutyWarningPct}%`,
      };
    case 'batteryLow': {
      const running =
        sample.rpm !== null &&
        sample.rpm >= ENGINE_HEALTH_TUNING.engineRunningRpm;
      return {
        channel,
        severity,
        value,
        alert: {
          kind: 'battery',
          severity,
          message: `Bateria a ${v}`,
        },
        historyTitle:
          severity === 'danger' ? 'Tensão crítica da bateria' : 'Bateria baixa',
        historyDescription: `${v} · ${
          running ? 'motor ligado' : 'motor desligado'
        } · verifique carga e alternador`,
      };
    }
    case 'batteryOver':
      return {
        channel,
        severity,
        value,
        alert: {
          kind: 'battery',
          severity,
          message: `Sobretensão: ${v}`,
        },
        historyTitle: 'Sobretensão da bateria',
        historyDescription: `${v} · limite ${limits.batteryOverV.toFixed(1)} V`,
      };
  }
}

interface ChannelStepInput {
  channel: EngineChannel;
  value: number | null;
  sustainMs: number;
  target: HealthLevel;
  emit: boolean;
  now: number;
  sample: TelemetrySample;
  limits: EngineHealthLimits;
  state: EngineHealthEvaluatorState;
  events: EventDelta<EngineHealthEvent, EngineEventUpdate>[];
  emitted: EngineAlertCandidate[];
}

function stepChannel(input: ChannelStepInput): ChannelState {
  const {
    channel,
    value,
    sustainMs,
    target,
    emit,
    now,
    sample,
    limits,
    state,
    events,
    emitted,
  } = input;
  const prev = state.channels[channel];
  const prevLevel = prev.level;

  let pendingSinceMs = prev.pendingSinceMs;
  if (target === 'ok' || value === null) {
    pendingSinceMs = null;
  } else if (pendingSinceMs === null) {
    pendingSinceMs = now;
  }
  const sustained =
    target !== 'ok' &&
    value !== null &&
    pendingSinceMs !== null &&
    now - pendingSinceMs >= sustainMs;
  const nextLevel: HealthLevel = sustained
    ? target
    : target === 'ok'
      ? 'ok'
      : prevLevel;

  let activeEventId = prev.activeEventId;
  let lastEmitAtMs = prev.lastEmitAtMs;

  if (nextLevel === 'ok' && activeEventId !== null) {
    // Episódio encerrado: congelar fim e duração no store.
    events.push({ type: 'close', id: activeEventId, endMs: now });
    activeEventId = null;
    pendingSinceMs = null;
  } else if (sustained) {
    if (activeEventId === null) {
      state.seq += 1;
      activeEventId = `eh-${state.seq}`;
      events.push({
        type: 'open',
        event: {
          id: activeEventId,
          channel,
          severity: nextLevel === 'danger' ? 'danger' : 'warning',
          startMs: now,
          endMs: null,
          durationMs: null,
          peak: value!,
          unit: CHANNEL_UNIT[channel],
          activeMapId: sample.activeMapId,
        },
      });
    } else {
      events.push({
        type: 'update',
        id: activeEventId,
        patch: {
          peak: value!,
          severity: nextLevel === 'danger' ? 'danger' : undefined,
          activeMapId: sample.activeMapId,
        },
      });
    }
  }

  const newEpisode = prevLevel === 'ok' && nextLevel !== 'ok';
  const escalated = prevLevel === 'warning' && nextLevel === 'danger';
  if (
    emit &&
    value !== null &&
    sustained &&
    (newEpisode || escalated) &&
    (escalated ||
      lastEmitAtMs === null ||
      now - lastEmitAtMs >= limits.cooldownMs)
  ) {
    lastEmitAtMs = now;
    emitted.push(
      buildCandidate(channel, nextLevel === 'danger' ? 'danger' : 'warning', value, limits, sample),
    );
  }

  return {
    level: nextLevel,
    pendingSinceMs,
    lastEmitAtMs,
    activeEventId,
  };
}

function stepEngineState(
  prev: EngineHealthEvaluatorState,
  rpm: number | null,
  now: number,
): { engineState: EngineState; runningSinceMs: number | null; rpmWindow: EngineHealthEvaluatorState['rpmWindow'] } {
  const t = ENGINE_HEALTH_TUNING;
  if (rpm === null) {
    return {
      engineState: 'unknown',
      runningSinceMs: null,
      rpmWindow: { min: Number.POSITIVE_INFINITY, max: 0, sinceMs: null },
    };
  }
  if (rpm < t.engineRunningRpm) {
    return {
      engineState: rpm <= 0 ? 'off' : 'cranking',
      runningSinceMs: null,
      rpmWindow: { min: Number.POSITIVE_INFINITY, max: 0, sinceMs: null },
    };
  }
  const sinceMs =
    prev.rpmWindow.sinceMs === null ||
    now - prev.rpmWindow.sinceMs > t.engineRunningConfirmMs
      ? now
      : prev.rpmWindow.sinceMs;
  const min = Math.min(prev.rpmWindow.min, rpm);
  const max = Math.max(prev.rpmWindow.max, rpm);
  const stable = max > 0 && (max - min) / max <= t.engineRpmStableFraction;
  const runningSinceMs = prev.runningSinceMs ?? now;
  const confirmed =
    stable && now - runningSinceMs >= t.engineRunningConfirmMs;
  return {
    engineState: confirmed ? 'running' : 'starting',
    runningSinceMs,
    rpmWindow: { min, max, sinceMs },
  };
}

function sensorDetail(kind: SensorSuspicionKind, sample: TelemetrySample): string {
  switch (kind) {
    case 'tpsOutOfRange':
      return `TPS fora de 0–100%: ${sample.tpsPct}`;
    case 'tpsStuck':
      return 'TPS travado com variação de RPM';
    case 'tpsImplausibleJump':
      return 'Salto de TPS fisicamente implausível';
    case 'tempImpossible':
      return `Temperatura impossível: ${sample.engineTempC} °C`;
    case 'voltageImpossible':
      return `Tensão impossível: ${sample.batteryV} V`;
  }
}

function stepSensorSuspicion(
  state: EngineHealthEvaluatorState,
  sample: TelemetrySample,
  now: number,
  engineState: EngineState,
  events: EventDelta<SensorSuspicionEvent, SensorEventUpdate>[],
): SensorSuspicionKind[] {
  const t = ENGINE_HEALTH_TUNING;
  const active = new Set<SensorSuspicionKind>();
  const tps = sample.tpsPct;
  const tpsValid =
    tps !== null &&
    Number.isFinite(tps) &&
    tps >= t.tpsMinValidPct &&
    tps <= t.tpsMaxValidPct;

  if (tps !== null && !tpsValid) active.add('tpsOutOfRange');
  if (
    sample.engineTempC !== null &&
    (sample.engineTempC < t.tempPlausibleMinC ||
      sample.engineTempC > t.tempPlausibleMaxC)
  ) {
    active.add('tempImpossible');
  }
  if (
    sample.batteryV !== null &&
    (sample.batteryV < 0 || sample.batteryV > t.voltagePlausibleMaxV)
  ) {
    active.add('voltageImpossible');
  }

  // TPS travado: exige motor rodando e RPM variando, para não confundir
  // acelerador fechado em marcha lenta estável com sensor travado.
  const tpsFlat =
    tpsValid &&
    state.stuckTps !== null &&
    Math.abs(tps! - state.stuckTps) <= 0.2;
  if (engineState === 'running' && tpsValid && tpsFlat) {
    if (state.stuckSinceMs === null) {
      state.stuckSinceMs = now;
      state.stuckRpmMin = sample.rpm;
      state.stuckRpmMax = sample.rpm;
    } else {
      state.stuckRpmMin = Math.min(state.stuckRpmMin ?? sample.rpm ?? 0, sample.rpm ?? 0);
      state.stuckRpmMax = Math.max(state.stuckRpmMax ?? sample.rpm ?? 0, sample.rpm ?? 0);
    }
    const rpmVariation =
      (state.stuckRpmMax ?? 0) - (state.stuckRpmMin ?? 0);
    if (
      now - state.stuckSinceMs >= t.tpsStuckMs &&
      rpmVariation >= t.tpsStuckRpmVariation
    ) {
      active.add('tpsStuck');
    }
  } else {
    state.stuckTps = tpsValid ? tps : null;
    state.stuckSinceMs = engineState === 'running' && tpsValid ? now : null;
    state.stuckRpmMin = sample.rpm;
    state.stuckRpmMax = sample.rpm;
  }

  // Dois saltos opostos e grandes em janela curta não são física de TPS.
  if (tpsValid && state.prevTps !== null && state.prevTpsDeltaAtMs !== null) {
    const delta = tps! - state.prevTps;
    const prevDelta = state.prevTpsDelta;
    if (
      now - state.prevTpsDeltaAtMs <= t.tpsJumpWindowMs &&
      Math.abs(delta) >= t.tpsJumpPct &&
      Math.abs(prevDelta) >= t.tpsJumpPct &&
      delta * prevDelta < 0
    ) {
      state.jumpActiveUntilMs = now + 1000;
    }
    state.prevTpsDelta = delta;
    state.prevTpsDeltaAtMs = now;
  }
  state.prevTps = tpsValid ? tps : null;
  if (state.jumpActiveUntilMs !== null && now <= state.jumpActiveUntilMs) {
    active.add('tpsImplausibleJump');
  } else {
    state.jumpActiveUntilMs = null;
  }

  for (const kind of SENSOR_KINDS) {
    const open = state.sensorOpen[kind];
    if (active.has(kind) && !open) {
      state.seq += 1;
      const entry = { id: `ss-${state.seq}`, startMs: now };
      state.sensorOpen[kind] = entry;
      events.push({
        type: 'open',
        event: {
          id: entry.id,
          kind,
          startMs: now,
          endMs: null,
          durationMs: null,
          detail: sensorDetail(kind, sample),
        },
      });
    } else if (active.has(kind) && open) {
      events.push({
        type: 'update',
        id: open.id,
        patch: { detail: sensorDetail(kind, sample) },
      });
    } else if (!active.has(kind) && open) {
      delete state.sensorOpen[kind];
      events.push({ type: 'close', id: open.id, endMs: now });
    }
  }
  return Array.from(active);
}

/** Passo puro do avaliador: devolve estado novo, sem mutar `prev`. */
export function evaluateEngineHealth(
  prev: EngineHealthEvaluatorState,
  sample: TelemetrySample,
  limits: EngineHealthLimits,
): EvaluationResult {
  const state: EngineHealthEvaluatorState = {
    ...prev,
    channels: {
      temperature: { ...prev.channels.temperature },
      duty: { ...prev.channels.duty },
      batteryLow: { ...prev.channels.batteryLow },
      batteryOver: { ...prev.channels.batteryOver },
    },
    rpmWindow: { ...prev.rpmWindow },
    sensorOpen: { ...prev.sensorOpen },
  };
  const t = ENGINE_HEALTH_TUNING;
  const now = sample.tMonoMs;
  const gaps = state.lastSampleAtMs !== null && now - state.lastSampleAtMs > t.maxSampleGapMs;
  if (gaps) {
    for (const channel of CHANNELS) {
      state.channels[channel].pendingSinceMs = null;
    }
  }
  state.lastSampleAtMs = now;

  const engine = stepEngineState(state, sample.rpm, now);
  state.engineState = engine.engineState;
  state.runningSinceMs = engine.runningSinceMs;
  state.rpmWindow = engine.rpmWindow;

  const events: EventDelta<EngineHealthEvent, EngineEventUpdate>[] = [];
  const sensorEvents: EventDelta<SensorSuspicionEvent, SensorEventUpdate>[] = [];
  const emitted: EngineAlertCandidate[] = [];
  const sensorKinds = stepSensorSuspicion(state, sample, now, state.engineState, sensorEvents);

  const duty = computeDutyCyclePct(sample.injectionMs, sample.rpm);
  const dutyWarnOff = limits.dutyWarningPct - limits.dutyHysteresisPct;
  const dutyDangerOff = limits.dutyDangerPct - limits.dutyHysteresisPct;
  state.channels.duty = stepChannel({
    channel: 'duty',
    value: duty,
    sustainMs: limits.dutySustainMs,
    target:
      duty === null
        ? 'ok'
        : hysteresisHighLevel(
            duty,
            state.channels.duty.level,
            limits.dutyWarningPct,
            limits.dutyDangerPct,
            dutyWarnOff,
            dutyDangerOff,
            true,
          ),
    emit: duty !== null,
    now,
    sample,
    limits,
    state,
    events,
    emitted,
  });

  const tempValid =
    sample.engineTempC !== null &&
    sample.engineTempC >= t.tempPlausibleMinC &&
    sample.engineTempC <= t.tempPlausibleMaxC;
  const temp = tempValid ? sample.engineTempC : null;
  state.channels.temperature = stepChannel({
    channel: 'temperature',
    value: temp,
    sustainMs: limits.tempSustainMs,
    target:
      temp === null
        ? 'ok'
        : hysteresisHighLevel(
            temp,
            state.channels.temperature.level,
            limits.tempWarningC,
            limits.tempDangerC,
            limits.tempWarningC - limits.tempHysteresisC,
            limits.tempDangerC - limits.tempHysteresisC,
            false,
          ),
    emit: temp !== null,
    now,
    sample,
    limits,
    state,
    events,
    emitted,
  });

  // Estabilidade de tensão + RPM consistente evitam alertar na queda da partida.
  const voltValid =
    sample.batteryV !== null &&
    sample.batteryV >= 0 &&
    sample.batteryV <= t.voltagePlausibleMaxV;
  const volt = voltValid ? sample.batteryV : null;
  const voltStable =
    volt === null ||
    state.lastVoltage === null ||
    Math.abs(volt - state.lastVoltage) <= t.batteryStableMaxStepV;
  if (volt !== null && !voltStable) {
    state.channels.batteryLow.pendingSinceMs = null;
    state.channels.batteryOver.pendingSinceMs = null;
  }
  const voltEligible = volt !== null && voltStable;
  state.lastVoltage = volt;

  const lowLimit =
    state.engineState === 'running'
      ? limits.batteryRunningLowV
      : state.engineState === 'off'
        ? limits.batteryOffLowV
        : null;
  const lowDangerLimit =
    lowLimit === null ? null : lowLimit - t.batteryLowDangerMarginV;
  const lowTarget =
    voltEligible && lowLimit !== null && lowDangerLimit !== null
      ? hysteresisLowLevel(
          volt!,
          state.channels.batteryLow.level,
          lowLimit,
          lowDangerLimit,
          lowLimit + limits.batteryHysteresisV,
          lowDangerLimit + limits.batteryHysteresisV,
        )
      : 'ok';
  state.channels.batteryLow = stepChannel({
    channel: 'batteryLow',
    value: voltEligible && lowLimit !== null ? volt : null,
    sustainMs: limits.batterySustainMs,
    target: lowTarget,
    emit: voltEligible && lowLimit !== null,
    now,
    sample,
    limits,
    state,
    events,
    emitted,
  });

  const overDangerLimit = limits.batteryOverV + t.batteryOverDangerMarginV;
  state.channels.batteryOver = stepChannel({
    channel: 'batteryOver',
    value: voltEligible ? volt : null,
    sustainMs: limits.batterySustainMs,
    target:
      voltEligible && volt !== null
        ? hysteresisHighLevel(
            volt,
            state.channels.batteryOver.level,
            limits.batteryOverV,
            overDangerLimit,
            limits.batteryOverV - limits.batteryHysteresisV,
            overDangerLimit - limits.batteryHysteresisV,
            true,
          )
        : 'ok',
    emit: voltEligible,
    now,
    sample,
    limits,
    state,
    events,
    emitted,
  });

  const tpsValid =
    sample.tpsPct !== null &&
    sample.tpsPct >= t.tpsMinValidPct &&
    sample.tpsPct <= t.tpsMaxValidPct;

  return {
    state,
    emitted,
    events,
    sensorEvents,
    snapshot: {
      tMonoMs: now,
      dutyCyclePct: duty,
      rpm: sample.rpm,
      tpsPct: tpsValid ? sample.tpsPct : null,
      engineTempC: temp,
      batteryV: volt,
      engineState: state.engineState,
      levels: {
        temperature: state.channels.temperature.level,
        duty: state.channels.duty.level,
        batteryLow: state.channels.batteryLow.level,
        batteryOver: state.channels.batteryOver.level,
      },
      sensorKinds,
      activeMapId: sample.activeMapId,
    },
  };
}

/** Prioridade de exibição: danger antes de warning; temperatura antes dos demais. */
export function pickHighestAlert(
  candidates: readonly EngineAlertCandidate[],
): EngineAlertCandidate | null {
  const rank: Record<EngineChannel, number> = {
    temperature: 3,
    duty: 2,
    batteryOver: 1,
    batteryLow: 0,
  };
  let best: EngineAlertCandidate | null = null;
  for (const c of candidates) {
    if (
      !best ||
      (c.severity === 'danger' && best.severity !== 'danger') ||
      (c.severity === best.severity && rank[c.channel] > rank[best.channel])
    ) {
      best = c;
    }
  }
  return best;
}
