/**
 * Store versionada de Saúde do Motor (função 3, app-only).
 * Persiste limites configuráveis e histórico de episódios (início, fim, pico,
 * duração) e de suspeitas de sensor, separados. Sem envio ao módulo.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  PERSISTENCE_KEYS,
  PERSISTENCE_VERSIONS,
  formatOrUnknown,
} from '../telemetry/contract';
import {
  DEFAULT_ENGINE_HEALTH_LIMITS,
  sanitizeLimits,
  type EngineHealthLimits,
} from './limits';
import type {
  EngineHealthEvent,
  EngineHealthSnapshot,
  EngineEventUpdate,
  EventDelta,
  SensorEventUpdate,
  SensorSuspicionEvent,
} from './types';

const MAX_EVENTS = 100;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function numInRange(
  value: unknown,
  min: number,
  max: number,
): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
    ? value
    : null;
}

function validateEngineEvent(raw: unknown): EngineHealthEvent | null {
  if (!isObject(raw)) {
    return null;
  }
  if (typeof raw.id !== 'string' || raw.id.length === 0 || raw.id.length > 128) {
    return null;
  }
  if (
    raw.channel !== 'temperature' &&
    raw.channel !== 'duty' &&
    raw.channel !== 'batteryLow' &&
    raw.channel !== 'batteryOver'
  ) {
    return null;
  }
  const severity = raw.severity === 'danger' ? 'danger' : raw.severity === 'warning' ? 'warning' : null;
  const startMs = numInRange(raw.startMs, 0, 1e15);
  const peak = numInRange(raw.peak, -100, 1000);
  if (!severity || startMs === null || peak === null) {
    return null;
  }
  const endMs = raw.endMs === null ? null : numInRange(raw.endMs, startMs, 1e15);
  const durationMs = raw.durationMs === null ? null : numInRange(raw.durationMs, 0, 1e12);
  if (endMs === undefined || durationMs === undefined) {
    return null;
  }
  const unit = raw.unit === '%' || raw.unit === '°C' || raw.unit === 'V' ? raw.unit : null;
  if (!unit) {
    return null;
  }
  const activeMapId = raw.activeMapId === null ? null : numInRange(raw.activeMapId, 0, 10);
  if (activeMapId === undefined) {
    return null;
  }
  return {
    id: raw.id,
    channel: raw.channel,
    severity,
    startMs,
    endMs,
    durationMs,
    peak,
    unit,
    activeMapId,
  };
}

function validateSensorEvent(raw: unknown): SensorSuspicionEvent | null {
  if (!isObject(raw)) {
    return null;
  }
  if (typeof raw.id !== 'string' || raw.id.length === 0 || raw.id.length > 128) {
    return null;
  }
  const validKinds = [
    'tpsOutOfRange',
    'tpsStuck',
    'tpsImplausibleJump',
    'tempImpossible',
    'voltageImpossible',
  ];
  if (typeof raw.kind !== 'string' || !validKinds.includes(raw.kind)) {
    return null;
  }
  const startMs = numInRange(raw.startMs, 0, 1e15);
  if (startMs === null || typeof raw.detail !== 'string') {
    return null;
  }
  const endMs = raw.endMs === null ? null : numInRange(raw.endMs, startMs, 1e15);
  const durationMs = raw.durationMs === null ? null : numInRange(raw.durationMs, 0, 1e12);
  if (endMs === undefined || durationMs === undefined) {
    return null;
  }
  return {
    id: raw.id,
    kind: raw.kind as SensorSuspicionEvent['kind'],
    startMs,
    endMs,
    durationMs,
    detail: raw.detail,
  };
}

function sanitizeArray<T extends { id: string }>(
  raw: unknown,
  fn: (item: unknown) => T | null,
): T[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const seen = new Set<string>();
  const result: T[] = [];
  for (const item of raw) {
    const parsed = fn(item);
    if (!parsed) {
      continue;
    }
    const id = parsed.id;
    if (seen.has(id)) {
      continue;
    }
    seen.add(id);
    result.push(parsed);
    if (result.length >= MAX_EVENTS) {
      break;
    }
  }
  return result;
}

export interface EngineHealthStoreState {
  limits: EngineHealthLimits;
  /** Volátil: última leitura interpretada, publicada pelo hook de alertas. */
  snapshot: EngineHealthSnapshot | null;
  events: EngineHealthEvent[];
  sensorEvents: SensorSuspicionEvent[];
  setSnapshot: (snapshot: EngineHealthSnapshot | null) => void;
  setLimit: <K extends keyof EngineHealthLimits>(
    key: K,
    value: EngineHealthLimits[K],
  ) => void;
  restoreDefaults: () => void;
  applyEventDeltas: (deltas: readonly EventDelta<EngineHealthEvent, EngineEventUpdate>[]) => void;
  applySensorDeltas: (
    deltas: readonly EventDelta<SensorSuspicionEvent, SensorEventUpdate>[],
  ) => void;
  clearEvents: () => void;
}

function applyDeltas<T extends { id: string; startMs: number }>(
  list: T[],
  deltas: readonly EventDelta<T, Partial<T>>[],
): T[] {
  if (deltas.length === 0) {
    return list;
  }
  const byId = new Map(list.map(item => [item.id, { ...item }]));
  for (const delta of deltas) {
    if (delta.type === 'open') {
      byId.set(delta.event.id, { ...delta.event });
    } else if (delta.type === 'update') {
      const current = byId.get(delta.id);
      if (current) {
        byId.set(delta.id, { ...current, ...delta.patch });
      }
    } else if (delta.type === 'close') {
      const current = byId.get(delta.id);
      if (current) {
        byId.set(delta.id, {
          ...current,
          endMs: delta.endMs,
          durationMs: Math.max(0, delta.endMs - current.startMs),
        } as T);
      }
    }
  }
  return Array.from(byId.values()).slice(-MAX_EVENTS);
}

function safePayload(persisted: unknown): Partial<EngineHealthStoreState> {
  if (!isObject(persisted)) {
    return { limits: DEFAULT_ENGINE_HEALTH_LIMITS, events: [], sensorEvents: [] };
  }
  return {
    limits: sanitizeLimits(persisted.limits as Partial<EngineHealthLimits> | null),
    events: sanitizeArray(persisted.events, validateEngineEvent),
    sensorEvents: sanitizeArray(persisted.sensorEvents, validateSensorEvent),
  };
}

/** Resumo legível de um episódio para exibição e histórico. */
export function formatEventSummary(event: EngineHealthEvent): string {
  const duration =
    event.durationMs === null
      ? 'em andamento'
      : `${(event.durationMs / 1000).toFixed(1)} s`;
  return `${formatOrUnknown(event.peak, event.unit === 'V' ? 1 : 0)} ${event.unit} · pico · ${duration}`;
}

export const useEngineHealthStore = create<EngineHealthStoreState>()(
  persist(
    (set, get) => ({
      limits: DEFAULT_ENGINE_HEALTH_LIMITS,
      snapshot: null,
      events: [],
      sensorEvents: [],

      setSnapshot: snapshot => set({ snapshot }),

      setLimit: (key, value) =>
        set({
          limits: sanitizeLimits({ ...get().limits, [key]: value }),
        }),

      restoreDefaults: () =>
        set({ limits: DEFAULT_ENGINE_HEALTH_LIMITS }),

      applyEventDeltas: deltas =>
        set(state => ({ events: applyDeltas(state.events, deltas) })),

      applySensorDeltas: deltas =>
        set(state => ({ sensorEvents: applyDeltas(state.sensorEvents, deltas) })),

      clearEvents: () => set({ events: [], sensorEvents: [] }),
    }),
    {
      name: PERSISTENCE_KEYS.engineHealth,
      version: PERSISTENCE_VERSIONS.engineHealth,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: state => ({
        limits: state.limits,
        events: state.events,
        sensorEvents: state.sensorEvents,
      }),
      migrate: persisted => safePayload(persisted),
      merge: (persisted, current) => ({ ...current, ...safePayload(persisted) }),
    },
  ),
);
