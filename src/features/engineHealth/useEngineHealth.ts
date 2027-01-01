/**
 * Hook de leitura da Saúde do Motor: expõe snapshot, limites e episódios à UI
 * sem que a UI conheça o avaliador nem o fluxo BLE. A avaliação roda uma única
 * vez em `useSafetyAlerts()` (montado no App.tsx), reaproveitando o sistema de
 * alertas existente.
 */

import { useMemo } from 'react';
import {
  useEngineHealthStore,
  formatEventSummary,
} from './store';
import type {
  EngineHealthEvent,
  SensorSuspicionEvent,
} from './types';

export interface EngineHealthEventView {
  id: string;
  title: string;
  summary: string;
  severity: 'warning' | 'danger';
}

export const SENSOR_KIND_LABELS: Record<SensorSuspicionEvent['kind'], string> = {
  tpsOutOfRange: 'TPS fora de 0–100%',
  tpsStuck: 'TPS travado com RPM variando',
  tpsImplausibleJump: 'Salto implausível de TPS',
  tempImpossible: 'Temperatura impossível',
  voltageImpossible: 'Tensão impossível',
};

const CHANNEL_LABELS: Record<EngineHealthEvent['channel'], string> = {
  temperature: 'Temperatura',
  duty: 'Duty cycle do injetor',
  batteryLow: 'Bateria baixa',
  batteryOver: 'Sobretensão',
};

export function useEngineHealth() {
  const snapshot = useEngineHealthStore(state => state.snapshot);
  const limits = useEngineHealthStore(state => state.limits);
  const events = useEngineHealthStore(state => state.events);
  const sensorEvents = useEngineHealthStore(state => state.sensorEvents);
  const setLimit = useEngineHealthStore(state => state.setLimit);
  const restoreDefaults = useEngineHealthStore(state => state.restoreDefaults);
  const clearEvents = useEngineHealthStore(state => state.clearEvents);

  const eventViews = useMemo<EngineHealthEventView[]>(
    () =>
      events
        .slice()
        .reverse()
        .map(event => ({
          id: event.id,
          title: CHANNEL_LABELS[event.channel],
          summary: formatEventSummary(event),
          severity: event.severity,
        })),
    [events],
  );

  const sensorViews = useMemo(
    () =>
      sensorEvents
        .slice()
        .reverse()
        .map(event => ({
          id: event.id,
          label: SENSOR_KIND_LABELS[event.kind],
          detail: event.detail,
          durationMs: event.durationMs,
        })),
    [sensorEvents],
  );

  return {
    snapshot,
    limits,
    events: eventViews,
    sensorEvents: sensorViews,
    setLimit,
    restoreDefaults,
    clearEvents,
  };
}
