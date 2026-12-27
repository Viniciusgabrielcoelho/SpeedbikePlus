import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { MapSendSession } from '../features/maps/mapSend';
import type { InjectionMap } from '../types';
import { nowIso, uid } from '../utils/id';

const RPM_BANDS = [1000, 2000, 3000, 4000, 5000, 6000, 8000, 10000, 12000];
const LOAD_BANDS = [0, 25, 50, 75, 100];

/** Modo de edição do acerto: injeção (% sobre o original) ou ignição (graus). */
export type MapMode = 'injection' | 'ignition';

/**
 * Mapa sintético de exemplo (não é um mapa real de moto).
 * Serve apenas para a UI e os tipos funcionarem enquanto o protocolo
 * de leitura/gravação do módulo não é conhecido.
 */
function buildValues(seed: number): number[][] {
  return RPM_BANDS.map((rpm, rpmIndex) =>
    LOAD_BANDS.map((load, loadIndex) => {
      const base = 2 + (rpm / 1000) * 0.8 + (load / 100) * 3;
      const wobble = Math.sin((rpmIndex + 1) * (loadIndex + 1) * seed) * 0.25;
      return Number((base + wobble).toFixed(2));
    }),
  );
}

/** Avanço de ignição sintético (graus), apenas para a UI desta fase. */
function buildIgnitionValues(seed: number): number[][] {
  return RPM_BANDS.map((rpm, rpmIndex) =>
    LOAD_BANDS.map((load, loadIndex) => {
      const advance =
        10 +
        (load / 100) * 20 -
        (rpm / 12000) * 6 +
        Math.sin((rpmIndex + 1) * (loadIndex + 1) * seed) * 1.8;
      return Number(advance.toFixed(1));
    }),
  );
}

function createMap(
  id: string,
  name: string,
  options: { locked: boolean; isPrivate: boolean; seed: number },
): InjectionMap {
  const timestamp = nowIso();
  return {
    id,
    name,
    description: options.isPrivate
      ? 'Mapa privado criado no app.'
      : 'Mapa de exemplo gerado localmente.',
    rpmBands: [...RPM_BANDS],
    loadBands: [...LOAD_BANDS],
    values: buildValues(options.seed),
    locked: options.locked,
    isPrivate: options.isPrivate,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

function createDefaultState() {
  const originalMap = createMap('original', 'Mapa original', {
    locked: true,
    isPrivate: false,
    seed: 1.3,
  });
  const map1 = createMap('map1', 'Mapa 1', {
    locked: false,
    isPrivate: false,
    seed: 2.1,
  });
  const map2 = createMap('map2', 'Mapa 2', {
    locked: false,
    isPrivate: false,
    seed: 3.7,
  });

  return {
    originalMap,
    map1,
    map2,
    privateMaps: [] as InjectionMap[],
    activeMapId: 'map1' as string | null,
    ignitionValues: {
      [originalMap.id]: buildIgnitionValues(1.3),
      [map1.id]: buildIgnitionValues(2.1),
      [map2.id]: buildIgnitionValues(3.7),
    } as Record<string, number[][]>,
    mapSendSession: {} as MapSendSession,
  };
}

interface MapsState {
  originalMap: InjectionMap | null;
  map1: InjectionMap | null;
  map2: InjectionMap | null;
  privateMaps: InjectionMap[];
  activeMapId: string | null;
  /** Matriz de ignição (graus) por id de mapa; ausente em dados antigos. */
  ignitionValues: Record<string, number[][]>;
  /** Snapshot persistido do último envio de mapa por índice do módulo. */
  mapSendSession: MapSendSession;
  setActiveMap: (id: string) => void;
  lockMap: (id: string) => void;
  unlockMap: (id: string) => void;
  deleteMap: (id: string) => void;
  addPrivateMap: (name: string) => string;
  renameMap: (id: string, name: string) => void;
  duplicateMap: (id: string, name?: string) => string | null;
  updateCell: (
    id: string,
    rpmIndex: number,
    loadIndex: number,
    value: number,
  ) => void;
  updateIgnitionCell: (
    id: string,
    rpmIndex: number,
    loadIndex: number,
    value: number,
  ) => void;
  replaceMatrix: (id: string, mode: MapMode, matrix: number[][]) => void;
  clearMap: (id: string) => void;
  setMapSendSession: (session: MapSendSession) => void;
  resetMaps: () => void;
}

function allMaps(state: MapsState): InjectionMap[] {
  return [
    ...(state.originalMap ? [state.originalMap] : []),
    ...(state.map1 ? [state.map1] : []),
    ...(state.map2 ? [state.map2] : []),
    ...state.privateMaps,
  ];
}

function mapById(state: MapsState, id: string): InjectionMap | undefined {
  return allMaps(state).find(map => map.id === id);
}

function replaceMap(state: MapsState, updated: InjectionMap): Partial<MapsState> {
  const patch: Partial<MapsState> = {};
  if (state.originalMap?.id === updated.id) {
    patch.originalMap = updated;
  }
  if (state.map1?.id === updated.id) {
    patch.map1 = updated;
  }
  if (state.map2?.id === updated.id) {
    patch.map2 = updated;
  }
  if (state.privateMaps.some(map => map.id === updated.id)) {
    patch.privateMaps = state.privateMaps.map(map =>
      map.id === updated.id ? updated : map,
    );
  }
  return patch;
}

function zeroMatrix(map: InjectionMap): number[][] {
  return map.rpmBands.map(() => map.loadBands.map(() => 0));
}

export const useMapsStore = create<MapsState>()(
  persist(
    (set, get) => ({
      ...createDefaultState(),

      /**
       * Troca o mapa ativo. O mapa original não pode ser ativado enquanto
       * estiver bloqueado.
       */
      setActiveMap: id => {
        const map = mapById(get(), id);
        if (!map || map.locked) {
          return;
        }
        set({ activeMapId: id });
      },

      lockMap: id => {
        const state = get();
        const map = mapById(state, id);
        if (!map) {
          return;
        }
        const patch: Partial<MapsState> = replaceMap(state, {
          ...map,
          locked: true,
          updatedAt: nowIso(),
        });
        // Um mapa bloqueado não pode continuar sendo o mapa ativo.
        if (state.activeMapId === id) {
          const fallback = [state.map1, state.map2, ...state.privateMaps].find(
            candidate =>
              candidate !== null && candidate.id !== id && !candidate.locked,
          );
          patch.activeMapId = fallback?.id ?? state.originalMap?.id ?? null;
        }
        set(patch);
      },

      unlockMap: id => {
        const map = mapById(get(), id);
        if (!map) {
          return;
        }
        set(
          replaceMap(get(), {
            ...map,
            locked: false,
            updatedAt: nowIso(),
          }),
        );
      },

      deleteMap: id => {
        const state = get();
        // O mapa original nunca é apagado.
        if (id === state.originalMap?.id) {
          return;
        }
        const nextActive =
          state.activeMapId === id ? state.originalMap?.id ?? null : state.activeMapId;
        const ignitionValues = { ...state.ignitionValues };
        delete ignitionValues[id];
        set({
          map1: state.map1?.id === id ? null : state.map1,
          map2: state.map2?.id === id ? null : state.map2,
          privateMaps: state.privateMaps.filter(map => map.id !== id),
          activeMapId: nextActive,
          ignitionValues,
        });
      },

      addPrivateMap: name => {
        const state = get();
        const map = createMap(uid('map'), name.trim() || 'Mapa privado', {
          locked: false,
          isPrivate: true,
          seed: 4.2 + state.privateMaps.length,
        });
        set({
          privateMaps: [...state.privateMaps, map],
          activeMapId: map.id,
          ignitionValues: {
            ...state.ignitionValues,
            [map.id]: buildIgnitionValues(4.2 + state.privateMaps.length),
          },
        });
        return map.id;
      },

      renameMap: (id, name) => {
        const state = get();
        const map = mapById(state, id);
        const trimmed = name.trim();
        if (!map || !trimmed) {
          return;
        }
        set(replaceMap(state, { ...map, name: trimmed, updatedAt: nowIso() }));
      },

      /** Duplica um mapa editável como novo mapa privado. */
      duplicateMap: (id, name) => {
        const state = get();
        const source = mapById(state, id);
        if (!source || source.locked) {
          return null;
        }
        const copy: InjectionMap = {
          ...source,
          id: uid('map'),
          name: (name ?? `${source.name} (cópia)`).trim() || `${source.name} (cópia)`,
          description: 'Cópia criada no app.',
          isPrivate: true,
          locked: false,
          values: source.values.map(row => [...row]),
          createdAt: nowIso(),
          updatedAt: nowIso(),
        };
        const ignition = (state.ignitionValues[id] ?? buildIgnitionValues(5.5)).map(
          row => [...row],
        );
        set({
          privateMaps: [...state.privateMaps, copy],
          ignitionValues: { ...state.ignitionValues, [copy.id]: ignition },
        });
        return copy.id;
      },

      updateCell: (id, rpmIndex, loadIndex, value) => {
        const state = get();
        const map = mapById(state, id);
        if (!map || map.locked) {
          return;
        }
        const values = map.values.map((row, rIndex) =>
          rIndex === rpmIndex
            ? row.map((cell, lIndex) => (lIndex === loadIndex ? value : cell))
            : row,
        );
        set(
          replaceMap(state, {
            ...map,
            values,
            updatedAt: nowIso(),
          }),
        );
      },

      updateIgnitionCell: (id, rpmIndex, loadIndex, value) => {
        const state = get();
        const map = mapById(state, id);
        if (!map || map.locked) {
          return;
        }
        const current =
          state.ignitionValues[id] ??
          map.rpmBands.map(() => map.loadBands.map(() => 0));
        const ignitionValues = current.map((row, rIndex) =>
          rIndex === rpmIndex
            ? row.map((cell, lIndex) => (lIndex === loadIndex ? value : cell))
            : row,
        );
        set({
          ignitionValues: { ...state.ignitionValues, [id]: ignitionValues },
        });
      },

      replaceMatrix: (id, mode, matrix) => {
        const state = get();
        const map = mapById(state, id);
        if (!map || map.locked) {
          return;
        }
        if (mode === 'injection') {
          set(
            replaceMap(state, {
              ...map,
              values: matrix,
              updatedAt: nowIso(),
            }),
          );
          return;
        }
        set({
          ignitionValues: { ...state.ignitionValues, [id]: matrix },
        });
      },

      /** Zera injeção e ignição do mapa (mantém o mapa na lista). */
      clearMap: id => {
        const state = get();
        const map = mapById(state, id);
        if (!map || map.locked) {
          return;
        }
        set({
          ...replaceMap(state, {
            ...map,
            values: zeroMatrix(map),
            updatedAt: nowIso(),
          }),
          ignitionValues: {
            ...state.ignitionValues,
            [id]: zeroMatrix(map),
          },
        });
      },

      setMapSendSession: session => set({ mapSendSession: session }),

      resetMaps: () => set(createDefaultState()),
    }),
    {
      name: 'speedbike.maps',
      storage: createJSONStorage(() => AsyncStorage),
      /**
       * Dados persistidos por versões anteriores não têm a matriz de ignição.
       * O merge preenche o que faltar sem descartar o acerto salvo.
       */
      merge: (persistedState, currentState) => {
        const merged = {
          ...currentState,
          ...(persistedState as Partial<MapsState>),
        };
        const maps = [
          merged.originalMap,
          merged.map1,
          merged.map2,
          ...(merged.privateMaps ?? []),
        ].filter((map): map is InjectionMap => Boolean(map));
        const ignitionValues: Record<string, number[][]> = {
          ...(merged.ignitionValues ?? {}),
        };
        maps.forEach((map, index) => {
          const matrix = ignitionValues[map.id];
          const valid =
            matrix !== undefined &&
            matrix.length === map.rpmBands.length &&
            matrix.every(row => row.length === map.loadBands.length);
          if (!valid) {
            ignitionValues[map.id] = buildIgnitionValues(1.7 + index);
          }
        });
        const activeMapId =
          merged.activeMapId && maps.some(map => map.id === merged.activeMapId)
            ? merged.activeMapId
            : [merged.map1, merged.map2, ...(merged.privateMaps ?? [])].find(
                map => map !== null && !map.locked,
              )?.id ??
              merged.originalMap?.id ??
              null;
        return {
          ...merged,
          privateMaps: merged.privateMaps ?? [],
          ignitionValues,
          mapSendSession: merged.mapSendSession ?? {},
          activeMapId,
        };
      },
    },
  ),
);
