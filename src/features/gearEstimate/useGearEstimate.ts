/**
 * Hook de Marcha Estimada para a UI: expoe apenas vista e acoes.
 * Conecta o fluxo unico de telemetria ao store sem setState por frame.
 */

import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import type { TelemetrySample } from '../telemetry/contract';
import { getCurrentTelemetrySample, subscribeTelemetrySample } from '../telemetry/telemetryStream';
import {
  defaultGearEstimateStore,
  type GearEstimateStore,
} from './store';

export interface GearEstimateActions {
  captureManualGear: (gear: number) => Promise<{ ok: boolean; reason: string | null }>;
  confirmSuggestions: () => Promise<{ ok: boolean; reason: string | null }>;
  changeGearCount: (gearCount: number) => Promise<{ ok: boolean; reason: string | null }>;
  setShiftLimit: (gear: number, rpm: number) => Promise<{ ok: boolean; reason: string | null }>;
  setDefaultShiftRpm: (rpm: number) => Promise<{ ok: boolean; reason: string | null }>;
  clearMaxSpeeds: () => Promise<void>;
  clearAndRelearn: () => Promise<void>;
}

export interface UseGearEstimateResult {
  view: ReturnType<GearEstimateStore['getSnapshot']>;
  actions: GearEstimateActions;
}

/**
 * Assina telemetria e persistencia por modulo/moto.
 * O store limita notificacoes de UI a ~250 ms; calculo roda por amostra.
 */
export function useGearEstimate(
  moduleId = 'default',
  store: GearEstimateStore = defaultGearEstimateStore,
): UseGearEstimateResult {
  const latestSample = useRef<TelemetrySample | null>(getCurrentTelemetrySample());
  const view = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);

  useEffect(() => {
    let active = true;
    store.load().then(() => {
      if (active) {
        latestSample.current = getCurrentTelemetrySample();
      }
    });
    return () => {
      active = false;
    };
  }, [store]);

  useEffect(() => {
    store.setModuleId(moduleId);
  }, [moduleId, store]);

  useEffect(() => {
    return subscribeTelemetrySample(sample => {
      latestSample.current = sample;
      store.ingestSample(sample);
    });
  }, [store]);

  const captureManualGear = useCallback(
    (gear: number) => store.captureManualGear(gear, latestSample.current),
    [store],
  );
  const confirmSuggestions = useCallback(
    () => store.confirmSuggestions(),
    [store],
  );
  const changeGearCount = useCallback(
    (gearCount: number) => store.changeGearCount(gearCount),
    [store],
  );
  const setShiftLimit = useCallback(
    (gear: number, rpm: number) => store.setShiftLimit(gear, rpm),
    [store],
  );
  const setDefaultShiftRpm = useCallback(
    (rpm: number) => store.setDefaultShiftRpm(rpm),
    [store],
  );
  const clearMaxSpeeds = useCallback(() => store.clearMaxSpeeds(), [store]);
  const clearAndRelearn = useCallback(() => store.clearAndRelearn(), [store]);

  return {
    view,
    actions: {
      captureManualGear,
      confirmSuggestions,
      changeGearCount,
      setShiftLimit,
      setDefaultShiftRpm,
      clearMaxSpeeds,
      clearAndRelearn,
    },
  };
}
