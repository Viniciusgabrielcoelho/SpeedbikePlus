import type { TelemetrySample } from '../src/features/telemetry/contract';
import { UNKNOWN_VALUE, formatOrUnknown } from '../src/features/telemetry/contract';
import {
  computeDutyCyclePct,
  createEngineHealthState,
  evaluateEngineHealth,
  pickHighestAlert,
} from '../src/features/engineHealth/evaluate';
import {
  DEFAULT_ENGINE_HEALTH_LIMITS,
  sanitizeLimits,
} from '../src/features/engineHealth/limits';
import {
  useEngineHealthStore,
  formatEventSummary,
} from '../src/features/engineHealth/store';
import type { EngineHealthEvaluatorState } from '../src/features/engineHealth/types';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
  },
}));

function sample(overrides: Partial<TelemetrySample>): TelemetrySample {
  return {
    tMonoMs: 0,
    rpm: 3000,
    tpsPct: 40,
    engineTempC: 85,
    batteryV: 13.8,
    injectionMs: 5,
    gpsSpeedKmh: null,
    gpsAccuracyM: null,
    activeMapId: 1,
    ...overrides,
  };
}

function runSequence(
  samples: readonly TelemetrySample[],
  limits = DEFAULT_ENGINE_HEALTH_LIMITS,
  initial: EngineHealthEvaluatorState = createEngineHealthState(),
) {
  let state = initial;
  const emitted = [];
  const events = [];
  const sensorEvents = [];
  let snapshot;
  for (const s of samples) {
    const result = evaluateEngineHealth(state, s, limits);
    state = result.state;
    emitted.push(...result.emitted);
    events.push(...result.events);
    sensorEvents.push(...result.sensorEvents);
    snapshot = result.snapshot;
  }
  return { state, emitted, events, sensorEvents, snapshot };
}

describe('saúde do motor — duty cycle e limites', () => {
  it('calcula duty cycle 4T com formula geral e devolve null sem leitura', () => {
    expect(computeDutyCyclePct(6, 8000)).toBe(40);
    expect(computeDutyCyclePct(6, 8000, 1)).toBe(80);
    expect(computeDutyCyclePct(null, 8000)).toBeNull();
    expect(computeDutyCyclePct(6, null)).toBeNull();
    expect(computeDutyCyclePct(30, 9000)).toBeNull();
  });

  it('mantem ordem dos limiares ao sanitizar', () => {
    const sanitized = sanitizeLimits({
      dutyWarningPct: 98,
      dutyDangerPct: 90,
      tempWarningC: 120,
      tempDangerC: 110,
    });
    expect(sanitized.dutyDangerPct).toBeGreaterThan(sanitized.dutyWarningPct);
    expect(sanitized.tempDangerC).toBeGreaterThan(sanitized.tempWarningC);
  });

  it('emite warning e danger de duty apos ~1 s sustentado', () => {
    const samples = [
      sample({ tMonoMs: 0, injectionMs: 10, rpm: 7000 }), // 58.3%
      sample({ tMonoMs: 500, injectionMs: 15, rpm: 7000 }), // 87.5% warning
      sample({ tMonoMs: 1500, injectionMs: 15, rpm: 7000 }), // warning sustentado
      sample({ tMonoMs: 2000, injectionMs: 17, rpm: 7000 }), // 99.2% danger
      sample({ tMonoMs: 3000, injectionMs: 17, rpm: 7000 }),
    ];
    const { emitted } = runSequence(samples);
    expect(emitted.map(e => `${e.channel}:${e.severity}`)).toEqual([
      'duty:warning',
      'duty:danger',
    ]);
  });
});

describe('escalação warning -> danger fura o cooldown', () => {
  it('emite danger mesmo 5 s depois do warning com cooldown de 60 s', () => {
    const limits = { ...DEFAULT_ENGINE_HEALTH_LIMITS, cooldownMs: 60_000, tempSustainMs: 0 };
    const first = evaluateEngineHealth(
      createEngineHealthState(),
      sample({ tMonoMs: 0, engineTempC: 96 }),
      limits,
    );
    expect(first.emitted).toHaveLength(1);
    expect(first.emitted[0].severity).toBe('warning');

    // 5 s depois, dentro do cooldown, temperatura sobe para danger.
    const second = evaluateEngineHealth(
      first.state,
      sample({ tMonoMs: 5000, engineTempC: 108 }),
      limits,
    );
    expect(second.emitted).toHaveLength(1);
    expect(second.emitted[0].severity).toBe('danger');
    expect(pickHighestAlert([...first.emitted, ...second.emitted])?.severity).toBe('danger');
  });

  it('nao repete warning dentro do cooldown sem escalacao', () => {
    const limits = { ...DEFAULT_ENGINE_HEALTH_LIMITS, cooldownMs: 60_000, tempSustainMs: 0 };
    const first = evaluateEngineHealth(
      createEngineHealthState(),
      sample({ tMonoMs: 0, engineTempC: 96 }),
      limits,
    );
    const second = evaluateEngineHealth(
      first.state,
      sample({ tMonoMs: 5000, engineTempC: 97 }),
      limits,
    );
    expect(second.emitted).toHaveLength(0);
  });
});

describe('bateria e estado do motor', () => {
  it('usa limite de desligado com motor parado e nao alerta na queda da partida', () => {
    const limits = { ...DEFAULT_ENGINE_HEALTH_LIMITS, batterySustainMs: 1500 };
    const cranking = runSequence([
      sample({ tMonoMs: 0, rpm: 0, batteryV: 11.9 }),
      sample({ tMonoMs: 300, rpm: 900, batteryV: 10.5 }),
      sample({ tMonoMs: 700, rpm: 1200, batteryV: 11.0 }),
    ], limits);
    expect(cranking.emitted).toHaveLength(0);

    const offLow = runSequence([
      sample({ tMonoMs: 0, rpm: 0, batteryV: 11.7 }),
      sample({ tMonoMs: 1000, rpm: 0, batteryV: 11.7 }),
      sample({ tMonoMs: 2000, rpm: 0, batteryV: 11.7 }),
    ], limits);
    expect(offLow.emitted.some(e => e.channel === 'batteryLow')).toBe(true);
  });

  it('usa limite mais alto com motor rodando sem carregar', () => {
    const limits = { ...DEFAULT_ENGINE_HEALTH_LIMITS, batterySustainMs: 1500 };
    const running = runSequence([
      sample({ tMonoMs: 0, rpm: 2500, batteryV: 12.4 }),
      sample({ tMonoMs: 1000, rpm: 2500, batteryV: 12.4 }),
      sample({ tMonoMs: 2000, rpm: 2500, batteryV: 12.4 }),
      sample({ tMonoMs: 3000, rpm: 2500, batteryV: 12.4 }),
      sample({ tMonoMs: 4000, rpm: 2500, batteryV: 12.4 }),
      sample({ tMonoMs: 5000, rpm: 2500, batteryV: 12.4 }),
    ], limits);
    expect(running.emitted.some(e => e.channel === 'batteryLow')).toBe(true);
    expect(running.snapshot?.engineState).toBe('running');
  });

  it('detecta sobretensao sustentada', () => {
    const over = runSequence([
      sample({ tMonoMs: 0, batteryV: 15.4 }),
      sample({ tMonoMs: 1000, batteryV: 15.4 }),
      sample({ tMonoMs: 2000, batteryV: 15.4 }),
    ]);
    expect(over.emitted.some(e => e.channel === 'batteryOver')).toBe(true);
  });
});

describe('suspeita de sensor separada de alerta de motor', () => {
  it('TPS fora de faixa gera suspeita e nao alerta de motor', () => {
    const result = runSequence([
      sample({ tMonoMs: 0, tpsPct: 120 }),
      sample({ tMonoMs: 500, tpsPct: 120 }),
    ]);
    expect(result.snapshot?.sensorKinds).toContain('tpsOutOfRange');
    expect(result.sensorEvents.length).toBeGreaterThan(0);
    expect(result.emitted).toHaveLength(0);
    expect(result.snapshot?.sensorKinds).toContain('tpsOutOfRange');
  });

  it('temperatura e tensao impossiveis viram suspeita, nao alerta', () => {
    const result = runSequence([sample({ tMonoMs: 0, engineTempC: 400, batteryV: 25 })]);
    expect(result.emitted).toHaveLength(0);
    expect(result.snapshot?.sensorKinds).toEqual(
      expect.arrayContaining(['tempImpossible', 'voltageImpossible']),
    );
  });
});

describe('episodios com inicio, fim, pico e duracao', () => {
  it('abre, atualiza pico e fecha episodio no store versionado', () => {
    useEngineHealthStore.getState().clearEvents();
    const first = evaluateEngineHealth(
      createEngineHealthState(),
      sample({ tMonoMs: 0, engineTempC: 96 }),
      { ...DEFAULT_ENGINE_HEALTH_LIMITS, tempSustainMs: 0 },
    );
    const peak = evaluateEngineHealth(
      first.state,
      sample({ tMonoMs: 1000, engineTempC: 101 }),
      { ...DEFAULT_ENGINE_HEALTH_LIMITS, tempSustainMs: 0 },
    );
    const closed = evaluateEngineHealth(
      peak.state,
      sample({ tMonoMs: 3000, engineTempC: 80 }),
      { ...DEFAULT_ENGINE_HEALTH_LIMITS, tempSustainMs: 0 },
    );
    const store = useEngineHealthStore.getState();
    store.applyEventDeltas([...first.events, ...peak.events, ...closed.events]);
    const event = useEngineHealthStore.getState().events[0];
    expect(event.startMs).toBe(0);
    expect(event.endMs).toBe(3000);
    expect(event.durationMs).toBe(3000);
    expect(event.peak).toBe(101);
    expect(formatEventSummary(event)).toContain('101 °C');
    expect(formatEventSummary(event)).toContain('3.0 s');
    expect(formatOrUnknown(null)).toBe(UNKNOWN_VALUE);
  });
});
