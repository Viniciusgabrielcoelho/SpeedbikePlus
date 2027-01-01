/**
 * Adaptador de fluxo único (BLE + GPS) para o contrato de telemetria.
 * App-only: apenas assina `bleService.onTelemetry` e `navigator.geolocation`;
 * nenhuma escrita, comando ou mudança de protocolo.
 */

import { bleService } from '../../services/ble';
import type { Telemetry } from '../../types';
import {
  buildTelemetrySample,
  monotonicNowMs,
  type GpsSample,
  type TelemetrySample,
} from './contract';

let latestSample: TelemetrySample | null = null;
let latestGps: GpsSample | null = null;
let latestRaw: Telemetry | null = null;
const listeners = new Set<(sample: TelemetrySample) => void>();
let started = false;
let stopBle: (() => void) | null = null;
let stopGps: (() => void) | null = null;

function publish(now = monotonicNowMs()): void {
  const sample = buildTelemetrySample(latestRaw, latestGps, now);
  latestSample = sample;
  for (const listener of listeners) {
    listener(sample);
  }
}

interface RNGeolocationPosition {
  coords?: {
    speed?: number | null;
    accuracy?: number | null;
  };
}

interface RNGeolocation {
  watchPosition?: (
    success: (position: RNGeolocationPosition) => void,
    error?: (error: unknown) => void,
    options?: { enableHighAccuracy?: boolean; interval?: number },
  ) => number | { id?: number };
  clearWatch?: (id: number) => void;
}

function startSources(): void {
  if (started) {
    return;
  }
  started = true;

  // Uma única assinatura BLE para todas as funções; nenhuma re-renderização
  // por frame (cada feature decide o próprio throttling de UI).
  stopBle = bleService.onTelemetry(raw => {
    latestRaw = raw;
    publish();
  });

  const geo = (globalThis as { navigator?: { geolocation?: RNGeolocation } })
    .navigator?.geolocation;
  if (geo && typeof geo.watchPosition === 'function') {
    const watchId = geo.watchPosition(
      position => {
        const speedMs = position.coords?.speed;
        const speedKmh =
          typeof speedMs === 'number' && Number.isFinite(speedMs)
            ? speedMs * 3.6
            : null;
        const accuracyM = position.coords?.accuracy ?? null;
        const tMonoMs = monotonicNowMs();
        latestGps = {
          tMonoMs,
          speedKmh,
          accuracyM: typeof accuracyM === 'number' ? accuracyM : null,
        };
        publish(tMonoMs);
      },
      () => {
        // Perda de fix: zera velocidade/precisão sem inventar valor.
        latestGps = null;
        publish();
      },
      { enableHighAccuracy: true, interval: 250 },
    );
    stopGps = () => {
      if (geo.clearWatch && watchId !== undefined) {
        geo.clearWatch(typeof watchId === 'number' ? watchId : (watchId.id ?? 0));
      }
    };
  }
}

/**
 * Assina o fluxo único de `TelemetrySample` (BLE + GPS).
 * Retorna função de cancelamento; não dispara setState nem efeito na UI.
 */
export function subscribeTelemetrySample(
  listener: (sample: TelemetrySample) => void,
): () => void {
  startSources();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      stopBle?.();
      stopBle = null;
      stopGps?.();
      stopGps = null;
      started = false;
      latestGps = null;
      latestRaw = null;
      latestSample = null;
    }
  };
}

/** Última amostra conhecida (ou `null`, sem campos inventados). */
export function getCurrentTelemetrySample(): TelemetrySample | null {
  return latestSample;
}
