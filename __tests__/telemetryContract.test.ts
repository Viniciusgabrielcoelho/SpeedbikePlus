import {
  UNKNOWN_VALUE,
  buildTelemetrySample,
  formatOrUnknown,
  PERSISTENCE_KEYS,
  PERSISTENCE_VERSIONS,
} from '../src/features/telemetry/contract';

describe('contrato compartilhado de telemetria', () => {
  it('preserva nulos em vez de inventar zero', () => {
    const sample = buildTelemetrySample(null, null, 1000);
    expect(sample.tMonoMs).toBe(1000);
    expect(sample.rpm).toBeNull();
    expect(sample.tpsPct).toBeNull();
    expect(sample.engineTempC).toBeNull();
    expect(sample.batteryV).toBeNull();
    expect(sample.injectionMs).toBeNull();
    expect(sample.gpsSpeedKmh).toBeNull();
    expect(sample.gpsAccuracyM).toBeNull();
    expect(sample.activeMapId).toBeNull();
  });

  it('rejeita valores nao finitos e fora da faixa', () => {
    const sample = buildTelemetrySample(
      {
        rpm: Number.NaN,
        temperature: 999,
        battery: -1,
        injection: 5.2,
        tps: 42,
      },
      { tMonoMs: 1, speedKmh: Number.POSITIVE_INFINITY, accuracyM: 8 },
      2000,
    );
    expect(sample.rpm).toBeNull();
    expect(sample.engineTempC).toBeNull();
    expect(sample.batteryV).toBeNull();
    expect(sample.injectionMs).toBe(5.2);
    expect(sample.tpsPct).toBe(42);
    expect(sample.gpsSpeedKmh).toBeNull();
    expect(sample.gpsAccuracyM).toBe(8);
  });

  it('formata ausencia como --', () => {
    expect(formatOrUnknown(null)).toBe(UNKNOWN_VALUE);
    expect(formatOrUnknown(Number.NaN)).toBe(UNKNOWN_VALUE);
    expect(formatOrUnknown(12.345, 1)).toBe('12.3');
  });

  it('define versao e chave por funcao', () => {
    expect(PERSISTENCE_VERSIONS).toEqual({
      engineHealth: 1,
      gearEstimate: 1,
      dragTimer: 1,
    });
    expect(new Set(Object.values(PERSISTENCE_KEYS)).size).toBe(3);
  });
});
