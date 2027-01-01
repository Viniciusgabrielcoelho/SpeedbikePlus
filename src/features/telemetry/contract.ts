/**
 * Contrato compartilhado das 3 funções app-only (saúde do motor, marcha
 * estimada, cronômetro de arrancada). Speedbike+ · React Native/TypeScript.
 *
 * Fonte única de verdade: nenhuma função cria seu próprio tipo de amostra,
 * formato de persistência ou canal de leitura. Arquivo puro, sem importar BLE,
 * protocolo, transporte, mapas, Two Step nem PIN. O adaptador de fluxo fica
 * em `telemetryStream.ts`.
 */

import type { Telemetry } from '../../types';

/** Amostra de GPS do celular; `null` significa ausência ou baixa confiança. */
export interface GpsSample {
  /** Relógio monotônico em ms, mesmo domínio de `TelemetrySample.tMonoMs`. */
  tMonoMs: number;
  /** Velocidade em km/h (nunca inventada: `null` se o GPS não trouxer). */
  speedKmh: number | null;
  /** Precisão horizontal em metros, quando reportada. */
  accuracyM: number | null;
}

/**
 * Amostra congelada entregue às 3 funções. Campos `null` são desconhecidos e
 * devem aparecer como `--` na UI — nunca como 0, neutro ou valor estimado.
 */
export interface TelemetrySample {
  /** Relógio monotônico em ms (performance.now quando disponível). */
  tMonoMs: number;
  /** RPM do módulo (TFAD). */
  rpm: number | null;
  /** TPS em porcentagem, quando o módulo fornece. */
  tpsPct: number | null;
  /** Temperatura reportada pelo módulo, em °C. */
  engineTempC: number | null;
  /** Tensão da bateria em V. */
  batteryV: number | null;
  /** Tempo de injeção em ms. */
  injectionMs: number | null;
  /** Velocidade via GPS do celular em km/h; `Telemetry.speed` NÃO é usada. */
  gpsSpeedKmh: number | null;
  /** Precisão do GPS em metros. */
  gpsAccuracyM: number | null;
  /** Índice do mapa ativo reportado pelo módulo. */
  activeMapId: number | null;
}

/** Texto único para valor ausente ou sem confiança. */
export const UNKNOWN_VALUE = '--';

/** Formata número finito ou devolve `--`; nunca inventa zero. */
export function formatOrUnknown(
  value: number | null | undefined,
  digits = 0,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return UNKNOWN_VALUE;
  }
  return value.toFixed(digits);
}

/** Versão do formato persistido de cada função. Toda persistência é versionada. */
export const PERSISTENCE_VERSIONS = {
  engineHealth: 1,
  gearEstimate: 1,
  dragTimer: 1,
} as const;

export type FeatureKey = keyof typeof PERSISTENCE_VERSIONS;

/** Nomes de chave no AsyncStorage, um por função. */
export const PERSISTENCE_KEYS: Record<FeatureKey, string> = {
  engineHealth: 'speedbike.engineHealth',
  gearEstimate: 'speedbike.gearEstimate',
  dragTimer: 'speedbike.dragTimer',
};

/** Número finito dentro de limites plausíveis, ou `null`. */
export function finiteInRange(
  value: number | null | undefined,
  min: number,
  max: number,
): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  if (value < min || value > max) {
    return null;
  }
  return value;
}

/** Relógio monotônico em ms (Hermes expõe `performance.now`). */
export function monotonicNowMs(): number {
  const perf = (globalThis as { performance?: { now?: () => number } })
    .performance;
  if (perf && typeof perf.now === 'function') {
    return perf.now();
  }
  return Date.now();
}

/**
 * Converte o frame cru do módulo + amostra de GPS em `TelemetrySample`.
 * Função pura: entrada inválida vira `null`, nunca zero.
 */
export function buildTelemetrySample(
  telemetry: Partial<Telemetry> | null,
  gps: GpsSample | null,
  tMonoMs = monotonicNowMs(),
): TelemetrySample {
  const data = telemetry ?? {};
  const gpsSpeed = gps ? finiteInRange(gps.speedKmh, 0, 600) : null;
  const gpsAccuracy = gps ? finiteInRange(gps.accuracyM, 0, 10_000) : null;
  return {
    tMonoMs,
    rpm: finiteInRange(data.rpm, 0, 30_000),
    tpsPct: finiteInRange(data.tps, -50, 200),
    engineTempC: finiteInRange(data.temperature, -50, 300),
    batteryV: finiteInRange(data.battery, 0, 30),
    injectionMs: finiteInRange(data.injection, 0, 100),
    gpsSpeedKmh: gpsSpeed,
    gpsAccuracyM: gpsAccuracy,
    activeMapId: finiteInRange(data.mapIndex, 0, 10),
  };
}
