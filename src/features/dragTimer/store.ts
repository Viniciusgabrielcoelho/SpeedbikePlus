/**
 * Histórico versionado de passagens válidas do cronômetro de arrancada.
 * Speedbike+ · React Native/TypeScript · app-only.
 *
 * Persistência em AsyncStorage sob `PERSISTENCE_KEYS.dragTimer`, versão
 * `PERSISTENCE_VERSIONS.dragTimer`. Cancelamentos nunca entram aqui.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  PERSISTENCE_KEYS,
  PERSISTENCE_VERSIONS,
} from '../telemetry/contract';
import { DRAG_MODES, type DragMode, type DragPass } from './engine';

const MAX_PASSES = 200;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function numInRange(
  value: unknown,
  min: number,
  max: number,
): number | null {
  return typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max
    ? value
    : null;
}

function nullableNumInRange(
  value: unknown,
  min: number,
  max: number,
): number | null | undefined {
  if (value === null || value === undefined) {
    return null;
  }
  return numInRange(value, min, max);
}

function isDragMode(value: unknown): value is DragMode {
  return (
    typeof value === 'string' &&
    (DRAG_MODES as readonly string[]).includes(value)
  );
}

/** Valida uma passagem persistida sem inventar campos ausentes. */
export function validateDragPass(raw: unknown): DragPass | null {
  if (!isObject(raw)) {
    return null;
  }
  if (typeof raw.id !== 'string' || raw.id.length === 0 || raw.id.length > 128) {
    return null;
  }
  if (
    typeof raw.recordedAtIso !== 'string' ||
    !Number.isFinite(Date.parse(raw.recordedAtIso))
  ) {
    return null;
  }
  if (!isDragMode(raw.mode)) {
    return null;
  }
  const elapsedMs = numInRange(raw.elapsedMs, 0, 180_000);
  const maxSpeedKmh = numInRange(raw.maxSpeedKmh, 0, 600);
  if (elapsedMs === null || maxSpeedKmh === null || elapsedMs <= 0) {
    return null;
  }
  const reactionMs = nullableNumInRange(raw.reactionMs, 0, 60_000);
  if (reactionMs === undefined) {
    return null;
  }
  const maxRpm = nullableNumInRange(raw.maxRpm, 0, 30_000);
  const engineTempC = nullableNumInRange(raw.engineTempC, -50, 300);
  const activeMapId = nullableNumInRange(raw.activeMapId, 0, 10);
  const gpsAccuracyM = nullableNumInRange(raw.gpsAccuracyM, 0, 10_000);
  if (
    maxRpm === undefined ||
    engineTempC === undefined ||
    activeMapId === undefined ||
    gpsAccuracyM === undefined
  ) {
    return null;
  }
  if (!isObject(raw.partials)) {
    return null;
  }
  const s0to30Ms = nullableNumInRange(raw.partials.s0to30Ms, 0, elapsedMs + 1);
  const s0to60Ms = nullableNumInRange(raw.partials.s0to60Ms, 0, elapsedMs + 1);
  if (s0to30Ms === undefined || s0to60Ms === undefined) {
    return null;
  }

  return {
    id: raw.id,
    recordedAtIso: raw.recordedAtIso,
    mode: raw.mode,
    elapsedMs,
    reactionMs,
    partials: { s0to30Ms, s0to60Ms },
    maxSpeedKmh,
    maxRpm,
    engineTempC,
    activeMapId,
    gpsAccuracyM,
  };
}

/** Filtra entradas corrompidas e limita o tamanho do histórico. */
export function validateDragPasses(
  raw: unknown,
  limit = MAX_PASSES,
): DragPass[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const seen = new Set<string>();
  const result: DragPass[] = [];
  for (const item of raw) {
    const pass = validateDragPass(item);
    if (!pass || seen.has(pass.id)) {
      continue;
    }
    seen.add(pass.id);
    result.push(pass);
    if (result.length >= limit) {
      break;
    }
  }
  return result;
}

/** Melhor tempo por modo: `elapsedMs` para 0-60/0-100, `reactionMs` para reação. */
export function bestTimeForMode(
  passes: readonly DragPass[],
  mode: DragMode,
): number | null {
  let best: number | null = null;
  for (const pass of passes) {
    if (pass.mode !== mode) {
      continue;
    }
    const time = mode === 'reaction' ? pass.reactionMs : pass.elapsedMs;
    if (time === null) {
      continue;
    }
    if (best === null || time < best) {
      best = time;
    }
  }
  return best;
}

export function bestDragTimes(
  passes: readonly DragPass[],
): Record<DragMode, number | null> {
  return {
    '0-60': bestTimeForMode(passes, '0-60'),
    '0-100': bestTimeForMode(passes, '0-100'),
    reaction: bestTimeForMode(passes, 'reaction'),
  };
}

export interface DragTimerStoreState {
  passes: DragPass[];
  recordPass: (pass: DragPass) => void;
  deletePass: (id: string) => void;
  clearHistory: () => void;
}

/** Sanitiza qualquer payload reidratado, inclusive da mesma versão. */
function safePayload(persisted: unknown): { passes: DragPass[] } {
  if (!isObject(persisted)) {
    return { passes: [] };
  }
  return { passes: validateDragPasses(persisted.passes) };
}

export const useDragTimerStore = create<DragTimerStoreState>()(
  persist(
    (set, get) => ({
      passes: [],

      recordPass: pass => {
        const valid = validateDragPass(pass);
        if (!valid || get().passes.some(item => item.id === valid.id)) {
          return;
        }
        set({ passes: [valid, ...get().passes].slice(0, MAX_PASSES) });
      },

      deletePass: id =>
        set({ passes: get().passes.filter(pass => pass.id !== id) }),

      clearHistory: () => set({ passes: [] }),
    }),
    {
      name: PERSISTENCE_KEYS.dragTimer,
      version: PERSISTENCE_VERSIONS.dragTimer,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: state => ({ passes: state.passes }),
      migrate: persisted => safePayload(persisted),
      merge: (persisted, current) => ({
        ...current,
        ...safePayload(persisted),
      }),
    },
  ),
);
