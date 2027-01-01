import {
  applySuggestedRatios,
  addLearningSample,
  captureManualRatio,
  deriveSuggestedRatios,
  setManualRatio,
} from '../src/features/gearEstimate/calibration';
import {
  checkLearnableSample,
  computeShiftLight,
  createEvaluatorState,
  createStabilityTracker,
  DEFAULT_SHIFT_RPM,
  evaluateGearSample,
  GEAR_DEBOUNCE_MS,
  recordMaxSpeed,
  validateRatioOrder,
} from '../src/features/gearEstimate/evaluator';
import {
  GearEstimateStore,
  migrateAndValidatePersisted,
  normalizeModuleId,
  storageKeyForModule,
} from '../src/features/gearEstimate/store';
import type { GearRatioEntry } from '../src/features/gearEstimate/types';
import {
  PERSISTENCE_KEYS,
  PERSISTENCE_VERSIONS,
  UNKNOWN_VALUE,
  type TelemetrySample,
} from '../src/features/telemetry/contract';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
  },
}));

function sample(overrides: Partial<TelemetrySample> = {}): TelemetrySample {
  return {
    tMonoMs: 0,
    rpm: 4000,
    tpsPct: 50,
    engineTempC: 85,
    batteryV: 13.8,
    injectionMs: 3,
    gpsSpeedKmh: 50,
    gpsAccuracyM: 5,
    activeMapId: 0,
    ...overrides,
  };
}

const RATIOS: GearRatioEntry[] = [
  { gear: 1, ratio: 120, source: 'manual', capturedAtMs: null },
  { gear: 2, ratio: 80, source: 'manual', capturedAtMs: null },
  { gear: 3, ratio: 60, source: 'manual', capturedAtMs: null },
  { gear: 4, ratio: 48, source: 'manual', capturedAtMs: null },
  { gear: 5, ratio: 40, source: 'manual', capturedAtMs: null },
];

const CONFIG = {
  ratios: RATIOS,
  shiftRpmByGear: { 2: 8500 },
  defaultShiftRpm: DEFAULT_SHIFT_RPM,
};

function feedStable(
  ratio: number,
  steps = 12,
  overrides: Partial<TelemetrySample> = {},
) {
  let state = createEvaluatorState();
  let last;
  for (let i = 0; i < steps; i += 1) {
    const tMonoMs = i * 100;
    last = evaluateGearSample(
      sample({
        rpm: ratio * 50,
        gpsSpeedKmh: 50,
        gpsAccuracyM: 5,
        ...overrides,
        tMonoMs,
      }),
      CONFIG,
      state,
    );
    state = last.state;
  }
  return last!;
}

describe('avaliador puro de ratio, debounce e confianca', () => {
  it('exige ratios estritamente decrescentes com motivo explicito', () => {
    expect(validateRatioOrder(RATIOS)).toEqual({ valid: true, reason: null });
    const invalid = validateRatioOrder([
      { gear: 1, ratio: 80 },
      { gear: 2, ratio: 80 },
    ]);
    expect(invalid.valid).toBe(false);
    expect(invalid.reason).toContain('marcha 2');
    expect(invalid.reason).toContain('menor');
    const ascending = validateRatioOrder([
      { gear: 1, ratio: 40 },
      { gear: 2, ratio: 80 },
    ]);
    expect(ascending.valid).toBe(false);
    expect(ascending.reason).toContain('Ordem invalida');
  });

  it('casa dentro de ±8% e rejeita fora da tolerancia', () => {
    // 4300/50 = 86, desvio de 7,5% do ratio 80 (2a marcha), dentro de ±8%.
    const accepted = feedStable(86, 12, { rpm: 4300, gpsSpeedKmh: 50 });
    expect(accepted.gear).toBe(2);
    expect(accepted.confidence).toBe('high');

    const rejected = feedStable(95, 12, { rpm: 4750, gpsSpeedKmh: 50 });
    expect(rejected.gear).toBeNull();
    expect(rejected.gearDisplay).toBe(UNKNOWN_VALUE);
    expect(rejected.confidence).toBe('unknown');
    expect(rejected.rejectionReason).toContain('tolerancia');
  });

  it('aplica debounce de 400 ms antes de exibir marcha', () => {
    let state = createEvaluatorState();
    const first = evaluateGearSample(sample({ tMonoMs: 0 }), CONFIG, state);
    state = first.state;
    expect(first.confidence).toBe('unknown');
    expect(first.gearDisplay).toBe(UNKNOWN_VALUE);

    const during = evaluateGearSample(
      sample({ tMonoMs: GEAR_DEBOUNCE_MS - 50 }),
      CONFIG,
      state,
    );
    expect(during.confidence).toBe('unknown');
    expect(during.gearDisplay).toBe(UNKNOWN_VALUE);

    const after = evaluateGearSample(
      sample({ tMonoMs: GEAR_DEBOUNCE_MS + 50 }),
      CONFIG,
      during.state,
    );
    expect(after.gear).toBe(2);
    expect(after.confidence).toBe('low');
  });

  it('so da confianca alta apos ~1 s de leitura estavel e RPM > 2.000', () => {
    const seed = evaluateGearSample(
      sample({ tMonoMs: 0, rpm: 1600, gpsSpeedKmh: 20 }),
      CONFIG,
      createEvaluatorState(),
    );
    const low = evaluateGearSample(
      sample({ tMonoMs: GEAR_DEBOUNCE_MS + 50, rpm: 1600, gpsSpeedKmh: 20 }),
      CONFIG,
      seed.state,
    );
    expect(low.gear).toBe(2);
    expect(low.confidence).toBe('low');
    expect(low.shiftLight).toBeNull();

    const high = feedStable(80);
    expect(high.confidence).toBe('high');
    expect(high.gear).toBe(2);
  });

  it('devolve -- com GPS ruim, RPM nulo ou velocidade ausente', () => {
    const badGps = feedStable(80, 12, { gpsAccuracyM: 25 });
    expect(badGps.gearDisplay).toBe(UNKNOWN_VALUE);
    expect(badGps.rejectionReason).toContain('GPS');

    const noGps = evaluateGearSample(sample({ gpsAccuracyM: null }), CONFIG);
    expect(noGps.gearDisplay).toBe(UNKNOWN_VALUE);

    const noRpm = evaluateGearSample(sample({ rpm: null }), CONFIG);
    expect(noRpm.gearDisplay).toBe(UNKNOWN_VALUE);
    expect(noRpm.confidence).toBe('unknown');
  });

  it('rejeita ambiguidade de faixas sobrepostas em vez de inventar marcha', () => {
    const ambiguousConfig = {
      ...CONFIG,
      ratios: [
        { gear: 1, ratio: 110, source: 'manual' as const, capturedAtMs: null },
        { gear: 2, ratio: 100, source: 'manual' as const, capturedAtMs: null },
      ],
    };
    const result = feedStable(105, 12);
    const overlap = evaluateGearSample(
      sample({ tMonoMs: 1200, rpm: 5250, gpsSpeedKmh: 50 }),
      ambiguousConfig,
      result.state,
    );
    expect(overlap.gearDisplay).toBe(UNKNOWN_VALUE);
    expect(overlap.rejectionReason).toContain('Ambiguidade');
  });

  it('detecta troca, embreagem ou patinagem por salto brusco de ratio', () => {
    const first = evaluateGearSample(sample({ tMonoMs: 0 }), CONFIG);
    const jumped = evaluateGearSample(
      sample({ tMonoMs: 100, rpm: 7200, gpsSpeedKmh: 50 }),
      CONFIG,
      first.state,
    );
    expect(jumped.gearDisplay).toBe(UNKNOWN_VALUE);
    expect(jumped.rejectionReason).toContain('patinagem');
  });

  it('shift light so aparece com confianca alta e respeita limite por marcha', () => {
    expect(computeShiftLight(null, 9000, { 2: 8500 })).toBeNull();
    expect(computeShiftLight(2, 8499, { 2: 8500 })).toEqual({
      active: false,
      limitRpm: 8500,
    });
    expect(computeShiftLight(2, 8500, { 2: 8500 })).toEqual({
      active: true,
      limitRpm: 8500,
    });
    expect(computeShiftLight(5, 9500, { 2: 8500 }, 9000)).toEqual({
      active: true,
      limitRpm: 9000,
    });

    const high = feedStable(80, 12, { rpm: 8600, gpsSpeedKmh: 107.5 });
    expect(high.confidence).toBe('high');
    expect(high.shiftLight).toEqual({ active: true, limitRpm: 8500 });
  });

  it('registra maxima por marcha so com confianca alta e GPS valido, com data/hora', () => {
    const empty = recordMaxSpeed({}, 2, 'low', sample({ gpsSpeedKmh: 120 }), 1_700_000_000_000);
    expect(empty).toEqual({});

    const highBadGps = recordMaxSpeed(
      {},
      2,
      'high',
      sample({ gpsSpeedKmh: 120, gpsAccuracyM: 30 }),
      1_700_000_000_000,
    );
    expect(highBadGps).toEqual({});

    const recorded = recordMaxSpeed(
      {},
      2,
      'high',
      sample({ gpsSpeedKmh: 120, gpsAccuracyM: 6 }),
      1_700_000_000_000,
    );
    expect(recorded[2]).toEqual({
      gear: 2,
      speedKmh: 120,
      recordedAtMs: 1_700_000_000_000,
      gpsAccuracyM: 6,
    });
    const lower = recordMaxSpeed(
      recorded,
      2,
      'high',
      sample({ gpsSpeedKmh: 110 }),
      1_700_000_001_000,
    );
    expect(lower[2].speedKmh).toBe(120);
  });
});

describe('calibracao manual e aprendizado por agrupamento', () => {
  it('so aprende acima de 20 km/h, 2000 RPM e GPS <= 15 m', () => {
    expect(checkLearnableSample(sample({ gpsSpeedKmh: 20 })).ok).toBe(false);
    expect(checkLearnableSample(sample({ rpm: 2000 })).ok).toBe(false);
    expect(checkLearnableSample(sample({ gpsAccuracyM: 15.1 })).ok).toBe(false);
    expect(checkLearnableSample(sample({ gpsAccuracyM: null })).ok).toBe(false);
    expect(checkLearnableSample(sample({ gpsSpeedKmh: 21, rpm: 2001, gpsAccuracyM: 15 })).ok).toBe(
      true,
    );
  });

  it('captura manual exige ~1 s estavel e rejeita ordem nao decrescente', () => {
    const early = captureManualRatio(sample({ tMonoMs: 200 }), 1, createStabilityTracker(), 1000);
    expect(early.ok).toBe(false);
    expect(early.reason).toContain('1 s');

    const goodTracker = updateTrackerForCapture();
    const good = captureManualRatio(
      sample({ tMonoMs: 1100, rpm: 4000, gpsSpeedKmh: 50 }),
      1,
      goodTracker,
      2000,
    );
    expect(good.ok).toBe(true);
    expect(good.entry?.source).toBe('manual');
    expect(good.entry?.capturedAtMs).toBe(2000);

    const added = setManualRatio([], good.entry!);
    expect(added.ok).toBe(true);
    const reversed = setManualRatio(added.ratios, {
      gear: 2,
      ratio: 150,
      source: 'manual',
      capturedAtMs: 3000,
    });
    expect(reversed.ok).toBe(false);
    expect(reversed.reason).toContain('Ordem invalida');
  });

  it('sugere ratios por agrupamento e exige confirmacao sem sobrescrever manual', () => {
    const samples = [
      ...Array(4).fill(120),
      ...Array(4).fill(80),
      ...Array(4).fill(60),
      ...Array(4).fill(48),
      ...Array(4).fill(40),
    ];
    const suggestion = deriveSuggestedRatios(samples, 5, 0.08, 5000);
    expect(suggestion.ok).toBe(true);
    expect(suggestion.suggestions.map(s => s.ratio)).toEqual([120, 80, 60, 48, 40]);

    const manual: GearRatioEntry[] = [
      { gear: 1, ratio: 125, source: 'manual', capturedAtMs: 1000 },
    ];
    expect(
      applySuggestedRatios(manual, suggestion.suggestions, false).ok,
    ).toBe(false);
    const applied = applySuggestedRatios(manual, suggestion.suggestions, true);
    expect(applied.ok).toBe(true);
    expect(applied.ratios.find(r => r.gear === 1)?.ratio).toBe(125);
    expect(applied.ratios.find(r => r.gear === 1)?.source).toBe('manual');
    expect(applied.ratios.find(r => r.gear === 2)?.ratio).toBe(80);
  });

  it('rejeita agrupamento com cobertura insuficiente ou ordem invalida', () => {
    const few = deriveSuggestedRatios([120, 80], 5);
    expect(few.ok).toBe(false);
    expect(few.reason).toContain('insuficientes');

    const wrongClusters = deriveSuggestedRatios(
      [...Array(5).fill(120), ...Array(5).fill(80)],
      5,
    );
    expect(wrongClusters.ok).toBe(false);
    expect(wrongClusters.reason).toContain('Agrupamento');
  });

  it('ignora amostras nao estaveis no aprendizado', () => {
    const result = addLearningSample(
      sample({ tMonoMs: 100, gpsSpeedKmh: 10 }),
      createStabilityTracker(),
      [],
      1000,
    );
    expect(result.added).toBe(false);
    expect(result.samples).toEqual([]);
    expect(result.reason).toContain('Velocidade');
  });
});

function updateTrackerForCapture() {
  let tracker = createStabilityTracker();
  for (let i = 0; i < 12; i += 1) {
    tracker = addLearningSample(
      sample({ tMonoMs: i * 100, rpm: 4000, gpsSpeedKmh: 50 }),
      tracker,
      [],
      1000,
    ).tracker;
  }
  return tracker;
}

describe('store persistente versionado por modulo', () => {
  function memoryStorage() {
    const map = new Map<string, string>();
    return {
      map,
      getItem: jest.fn(async (key: string) => map.get(key) ?? null),
      setItem: jest.fn(async (key: string, value: string) => {
        map.set(key, value);
      }),
      removeItem: jest.fn(async (key: string) => {
        map.delete(key);
      }),
    };
  }

  it('usa chave de PERSISTENCE_KEYS.gearEstimate por modulo e versao atual', () => {
    expect(storageKeyForModule('Moto/1')).toBe(
      `${PERSISTENCE_KEYS.gearEstimate}:moto1`,
    );
    expect(normalizeModuleId('  ')).toBe('default');
    expect(PERSISTENCE_VERSIONS.gearEstimate).toBe(1);
  });

  it('migra v0 para v1, rejeita versao futura e corrompido sem quebrar', () => {
    const legacy = JSON.stringify({
      gearCount: 5,
      ratios: RATIOS,
      maxSpeedByGear: {
        '2': { gear: 2, speedKmh: 130, recordedAtMs: 1700000000000, gpsAccuracyM: 4 },
      },
    });
    const migrated = migrateAndValidatePersisted(legacy, 'moto-a');
    expect(migrated.migrated).toBe(true);
    expect(migrated.state.version).toBe(PERSISTENCE_VERSIONS.gearEstimate);
    expect(migrated.state.ratios).toHaveLength(5);
    expect(migrated.state.maxSpeedByGear[2].speedKmh).toBe(130);

    const future = migrateAndValidatePersisted({ version: 99, ratios: RATIOS }, 'moto-a');
    expect(future.state.ratios).toEqual([]);
    expect(future.reason).toContain('Versao persistida');

    const broken = migrateAndValidatePersisted('{json-invalido', 'moto-a');
    expect(broken.state.version).toBe(1);
    expect(broken.reason).toContain('corrompido');

    const badOrder = migrateAndValidatePersisted(
      {
        version: 1,
        ratios: [
          { gear: 1, ratio: 40, source: 'manual', capturedAtMs: null },
          { gear: 2, ratio: 80, source: 'manual', capturedAtMs: null },
        ],
      },
      'moto-a',
    );
    expect(badOrder.state.ratios).toEqual([]);
    expect(badOrder.reason).toContain('ordem de ratios');
  });

  it('persiste calibracao, maximas e limites; separa modulos e permite zerar/apagar', async () => {
    const storage = memoryStorage();
    const store = new GearEstimateStore('moto-a', storage);
    await store.load();
    // Sem janela estavel, captura falha: confirma que store nao inventa calibracao.
    const premature = await store.captureManualGear(
      1,
      sample({ tMonoMs: 100, rpm: 4000, gpsSpeedKmh: 50 }),
    );
    expect(premature.ok).toBe(false);
    expect(store.getPersistedState().ratios).toEqual([]);

    const seeded = migrateAndValidatePersisted(
      {
        version: 1,
        moduleId: 'moto-a',
        ratios: RATIOS,
        shiftRpmByGear: { 2: 8500 },
        defaultShiftRpm: 9000,
        maxSpeedByGear: {},
        learningSamples: [],
      },
      'moto-a',
    ).state;
    await storage.setItem(storageKeyForModule('moto-a'), JSON.stringify(seeded));
    await store.load();

    let notified = 0;
    const unsubscribe = store.subscribe(() => {
      notified += 1;
    });
    // Amostra estavel por ~1 s (tMonoMs 0..1100) com confianca alta.
    for (let i = 0; i < 12; i += 1) {
      store.ingestSample(
        sample({ tMonoMs: i * 100, rpm: 4300, gpsSpeedKmh: 50, gpsAccuracyM: 5 }),
        1_700_000_000_000 + i * 100,
      );
    }
    expect(store.getSnapshot().gearDisplay).toBe('2');
    expect(store.getSnapshot().confidence).toBe('high');
    expect(store.getSnapshot().shiftLight).toEqual({
      active: false,
      limitRpm: 8500,
    });
    expect(store.getSnapshot().maxSpeedByGear[2].speedKmh).toBe(50);
    expect(notified).toBeLessThanOrEqual(6); // throttling: sem setState por frame

    const saved = JSON.parse(storage.map.get(storageKeyForModule('moto-a'))!) as {
      version: number;
      maxSpeedByGear: Record<string, { speedKmh: number; recordedAtMs: number }>;
    };
    expect(saved.version).toBe(1);
    expect(saved.maxSpeedByGear['2'].recordedAtMs).toBe(1_700_000_001_000);

    expect((await store.setShiftLimit(2, 8000)).ok).toBe(true);
    expect((await store.setShiftLimit(99, 8000)).ok).toBe(false);
    expect((await store.setDefaultShiftRpm(9500)).ok).toBe(true);
    await store.clearMaxSpeeds();
    expect(store.getSnapshot().maxSpeedByGear).toEqual({});

    await store.setModuleId('moto-b');
    expect(store.getSnapshot().ratios).toEqual([]);
    expect(store.getSnapshot().moduleId).toBe('moto-b');
    await store.setModuleId('moto-a');
    expect(store.getSnapshot().ratios).toHaveLength(5);
    expect(store.getSnapshot().defaultShiftRpm).toBe(9500);

    await store.clearAndRelearn();
    expect(store.getSnapshot().ratios).toEqual([]);
    const cleared = JSON.parse(storage.map.get(storageKeyForModule('moto-a'))!) as {
      ratios: unknown[];
      maxSpeedByGear: unknown;
      learningSamples: unknown[];
    };
    expect(cleared.ratios).toEqual([]);
    expect(cleared.maxSpeedByGear).toEqual({});
    expect(cleared.learningSamples).toEqual([]);
    unsubscribe();
  });
});
