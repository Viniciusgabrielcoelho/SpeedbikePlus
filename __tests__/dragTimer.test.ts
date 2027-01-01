import type { TelemetrySample } from '../src/features/telemetry/contract';
import { UNKNOWN_VALUE } from '../src/features/telemetry/contract';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
  },
}));

import {
  DEFAULT_DRAG_CONFIG,
  advanceDrag,
  armDrag,
  cancelDrag,
  canArmDrag,
  createDragState,
  detectLaunch,
  linearCrossingMs,
  setDragMode,
  tickDrag,
} from '../src/features/dragTimer/engine';
import {
  bestTimeForMode,
  useDragTimerStore,
  validateDragPass,
  validateDragPasses,
} from '../src/features/dragTimer/store';
import { DRAG_LIMITATION_TEXT } from '../src/features/dragTimer/engine';
import {
  buildDragTimerView,
  formatDragSeconds,
} from '../src/features/dragTimer/viewModel';

function sample(overrides: Partial<TelemetrySample>): TelemetrySample {
  return {
    tMonoMs: 0,
    rpm: null,
    tpsPct: null,
    engineTempC: null,
    batteryV: null,
    injectionMs: null,
    gpsSpeedKmh: null,
    gpsAccuracyM: null,
    activeMapId: null,
    ...overrides,
  };
}

const META = () => ({ id: 'drag-test', recordedAtIso: '2027-01-01T12:00:00.000Z' });
const IDLE = sample({
  tMonoMs: 0,
  gpsSpeedKmh: 0,
  gpsAccuracyM: 5,
  rpm: 1100,
  tpsPct: 5,
  engineTempC: 82,
  activeMapId: 1,
});

/** Leva a máquina ao estado `armed` após 1 s parado com GPS preciso. */
function armedState(mode: '0-60' | '0-100' | 'reaction' = '0-60') {
  let state = createDragState(mode);
  for (const t of [0, 500, 1000]) {
    state = advanceDrag(state, { ...IDLE, tMonoMs: t }).state;
  }
  const armed = armDrag(state, 1000, 2000);
  if (armed.phase !== (mode === 'reaction' ? 'waiting' : 'armed')) {
    throw new Error(`arm falhou: ${armed.phase}`);
  }
  return armed;
}

describe('cronometro de arrancada — maquina pura', () => {
  it('interpola linearmente o cruzamento de velocidade', () => {
    const prev = sample({ tMonoMs: 1000, gpsSpeedKmh: 50 });
    const curr = sample({ tMonoMs: 1500, gpsSpeedKmh: 70 });
    expect(linearCrossingMs(prev, curr, 60)).toBe(1250);
    expect(linearCrossingMs(curr, prev, 60)).toBeNull();
    expect(linearCrossingMs(prev, curr, 90)).toBeNull();
    expect(linearCrossingMs(prev, sample({ tMonoMs: 1500, gpsSpeedKmh: null }), 60)).toBeNull();
  });

  it('arma somente apos ~1 s parado com GPS preciso', () => {
    const beforeHold = advanceDrag(
      advanceDrag(createDragState(), { ...IDLE, tMonoMs: 0 }).state,
      { ...IDLE, tMonoMs: 500 },
    ).state;
    expect(canArmDrag(beforeHold, 500)).toBe(false);
    expect(canArmDrag(beforeHold, 1000)).toBe(true);

    const inaccurate = advanceDrag(
      createDragState(),
      sample({ tMonoMs: 0, gpsSpeedKmh: 0, gpsAccuracyM: 30 }),
    ).state;
    expect(canArmDrag(inaccurate, 2000)).toBe(false);

    const moving = advanceDrag(
      createDragState(),
      sample({ tMonoMs: 0, gpsSpeedKmh: 6, gpsAccuracyM: 4 }),
    ).state;
    expect(canArmDrag(moving, 2000)).toBe(false);
  });

  it('registra passagem 0-60 com interpolacao e parciais', () => {
    const armed = armedState('0-60');
    const launched = advanceDrag(armed, sample({
      tMonoMs: 1200,
      gpsSpeedKmh: 4,
      gpsAccuracyM: 5,
      rpm: 3000,
      tpsPct: 40,
      engineTempC: 85,
      activeMapId: 2,
    }), DEFAULT_DRAG_CONFIG, META);
    expect(launched.event).toBe('launched');
    expect(launched.state.phase).toBe('running');

    const partial = advanceDrag(launched.state, sample({
      tMonoMs: 1300,
      gpsSpeedKmh: 35,
      gpsAccuracyM: 5,
      rpm: 5000,
    }), DEFAULT_DRAG_CONFIG, META);
    const finished = advanceDrag(partial.state, sample({
      tMonoMs: 1500,
      gpsSpeedKmh: 70,
      gpsAccuracyM: 5,
      rpm: 7000,
    }), DEFAULT_DRAG_CONFIG, META);

    expect(finished.event).toBe('finished');
    expect(finished.state.phase).toBe('finished');
    const pass = finished.state.lastResult;
    expect(pass).not.toBeNull();
    expect(pass?.elapsedMs).toBeCloseTo(242.857, 2);
    expect(pass?.partials.s0to30Ms).toBeCloseTo(83.871, 2);
    expect(pass?.partials.s0to60Ms).toBeCloseTo(242.857, 2);
    expect(pass?.maxSpeedKmh).toBe(70);
    expect(pass?.maxRpm).toBe(7000);
    expect(pass?.engineTempC).toBe(85);
    expect(pass?.activeMapId).toBe(2);
    expect(pass?.gpsAccuracyM).toBe(5);
  });

  it('cancela com motivo quando GPS degrada', () => {
    const launched = advanceDrag(armedState(), sample({
      tMonoMs: 1200,
      gpsSpeedKmh: 4,
      gpsAccuracyM: 5,
      rpm: 3000,
    }));
    const degraded = advanceDrag(launched.state, sample({
      tMonoMs: 1400,
      gpsSpeedKmh: 30,
      gpsAccuracyM: 40,
    }));
    expect(degraded.event).toBe('cancelled');
    expect(degraded.state.phase).toBe('cancelled');
    expect(degraded.state.cancellation?.reason).toBe('gps_degraded');
    expect(degraded.state.lastResult).toBeNull();
  });

  it('cancela se frear antes do alvo', () => {
    let state = armedState().phase === 'armed' ? armedState() : armedState();
    state = advanceDrag(state, sample({ tMonoMs: 1200, gpsSpeedKmh: 4, gpsAccuracyM: 5, rpm: 3000 })).state;
    state = advanceDrag(state, sample({ tMonoMs: 1400, gpsSpeedKmh: 40, gpsAccuracyM: 5, rpm: 5000 })).state;
    const braked = advanceDrag(state, sample({ tMonoMs: 1600, gpsSpeedKmh: 30, gpsAccuracyM: 5, rpm: 4000 }));
    expect(braked.state.cancellation?.reason).toBe('braked_before_target');
  });

  it('cancela por timeout sem gerar passagem', () => {
    const launched = advanceDrag(armedState(), sample({
      tMonoMs: 1200,
      gpsSpeedKmh: 4,
      gpsAccuracyM: 5,
      rpm: 3000,
    })).state;
    const fastCfg = {
      ...DEFAULT_DRAG_CONFIG,
      maxGpsGapMs: 1000,
      timeoutMs: { ...DEFAULT_DRAG_CONFIG.timeoutMs, '0-60': 500 },
    };
    const timedOut = tickDrag(launched, 1701, fastCfg);
    expect(timedOut.event).toBe('cancelled');
    expect(timedOut.state.cancellation?.reason).toBe('timeout');
    expect(timedOut.state.lastResult).toBeNull();
  });

  it('invalida largada falsa antes do verde no modo reacao', () => {
    const waiting = armedState('reaction');
    const falseStart = advanceDrag(waiting, sample({
      tMonoMs: 1500,
      gpsSpeedKmh: 5,
      gpsAccuracyM: 5,
      rpm: 1200,
    }));
    expect(falseStart.event).toBe('cancelled');
    expect(falseStart.state.cancellation?.reason).toBe('false_start');
  });

  it('mede reacao aproximada apos o sinal verde', () => {
    const waiting = armedState('reaction');
    expect(setDragMode(waiting, '0-60')).toBe(waiting);
    const green = tickDrag(waiting, 3000);
    expect(green.event).toBe('green');
    const launched = advanceDrag(green.state, sample({
      tMonoMs: 3300,
      gpsSpeedKmh: 5,
      gpsAccuracyM: 5,
      rpm: 3000,
      tpsPct: 40,
    }));
    expect(launched.event).toBe('launched');
    expect(launched.state.reactionMs).toBe(300);
    expect(detectLaunch(null, sample({ tMonoMs: 1, gpsSpeedKmh: 5, gpsAccuracyM: 5 }))).toBe(true);
  });

  it('cancelamento manual nao vira passagem valida', () => {
    const cancelled = cancelDrag(armedState(), 1250);
    expect(cancelled.phase).toBe('cancelled');
    expect(cancelled.lastResult).toBeNull();
    expect(cancelled.cancellation?.reason).toBe('user_cancelled');
  });
});

describe('cronometro — persistencia versionada e viewModel', () => {
  const validPass = {
    id: 'p1',
    recordedAtIso: '2027-01-01T12:00:00.000Z',
    mode: '0-60' as const,
    elapsedMs: 4200,
    reactionMs: null,
    partials: { s0to30Ms: 1800, s0to60Ms: 4200 },
    maxSpeedKmh: 61,
    maxRpm: 7200,
    engineTempC: 88,
    activeMapId: 1,
    gpsAccuracyM: 4.5,
  };

  it('rejeita passagem invalida e deduplica entradas', () => {
    expect(validateDragPass({ ...validPass, elapsedMs: -1 })).toBeNull();
    expect(validateDragPass({ ...validPass, mode: 'unknown' })).toBeNull();
    expect(validateDragPass(null)).toBeNull();
    expect(validateDragPasses([validPass, validPass, { id: 'bad' }])).toHaveLength(1);
  });

  it('grava, calcula melhor tempo, apaga e limpa', () => {
    const store = useDragTimerStore.getState();
    store.clearHistory();
    store.recordPass(validPass);
    store.recordPass({ ...validPass, id: 'p2', elapsedMs: 3900 });
    store.recordPass({ ...validPass, id: 'p3', mode: 'reaction', reactionMs: 410, elapsedMs: 5000 });
    expect(bestTimeForMode(useDragTimerStore.getState().passes, '0-60')).toBe(3900);
    expect(bestTimeForMode(useDragTimerStore.getState().passes, 'reaction')).toBe(410);
    useDragTimerStore.getState().deletePass('p2');
    expect(bestTimeForMode(useDragTimerStore.getState().passes, '0-60')).toBe(4200);
    useDragTimerStore.getState().clearHistory();
    expect(useDragTimerStore.getState().passes).toHaveLength(0);
  });

  it('formata ausencia como -- e expoe limitacao do GPS', () => {
    expect(formatDragSeconds(null)).toBe(UNKNOWN_VALUE);
    expect(formatDragSeconds(4200)).toBe('4.20 s');
    const view = buildDragTimerView(
      createDragState(),
      [validPass],
      0,
      { setMode: () => undefined, arm: () => undefined, cancel: () => undefined, deletePass: () => undefined, clearHistory: () => undefined },
      false,
      'Pare a moto',
    );
    expect(view.bestTimes['0-60']).toBe('4.20 s');
    expect(view.bestTimes['0-100']).toBe(UNKNOWN_VALUE);
    expect(view.limitationText).toBe(DRAG_LIMITATION_TEXT);
    expect(view.history).toHaveLength(1);
    expect(view.history[0].isBest).toBe(true);
  });
});
