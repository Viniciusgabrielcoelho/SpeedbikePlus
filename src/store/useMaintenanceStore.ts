import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  addMonths,
  MAINTENANCE_TYPES,
} from '../features/maintenance/maintenanceMeta';
import type {
  MaintenanceRecord,
  MaintenanceSchedule,
  NewMaintenanceInput,
} from '../features/maintenance/types';
import { nowIso, uid } from '../utils/id';

interface MaintenanceState {
  schedules: MaintenanceSchedule[];
  records: MaintenanceRecord[];
  /** Odômetro atual informado por moto. */
  odometers: Record<string, number>;
  setOdometer: (motorcycleId: string, km: number) => void;
  registerMaintenance: (
    input: NewMaintenanceInput,
  ) => MaintenanceSchedule | null;
  removeSchedule: (id: string) => void;
  removeRecord: (id: string) => void;
  clearForMotorcycle: (motorcycleId: string) => void;
}

const MAX_RECORDS = 200;

export const useMaintenanceStore = create<MaintenanceState>()(
  persist(
    (set, get) => ({
      schedules: [],
      records: [],
      odometers: {},

      setOdometer: (motorcycleId, km) =>
        set({
          odometers: {
            ...get().odometers,
            [motorcycleId]: Math.max(0, Math.round(km)),
          },
        }),

      /**
       * Registra uma manutenção feita e reprograma a próxima ocorrência
       * do mesmo tipo para a mesma moto (data e odômetro).
       */
      registerMaintenance: input => {
        const type = MAINTENANCE_TYPES.find(item => item.id === input.type);
        if (!type) {
          return null;
        }

        const odometer = Math.max(0, Math.round(input.odometer));
        const existing = get().schedules.find(
          schedule =>
            schedule.motorcycleId === input.motorcycleId &&
            schedule.type === input.type,
        );

        const schedule: MaintenanceSchedule = {
          id: existing?.id ?? uid('mnt'),
          motorcycleId: input.motorcycleId,
          type: input.type,
          lastDate: input.date,
          lastOdometer: odometer,
          nextDate: addMonths(input.date, type.intervalMonths),
          nextOdometer: odometer + type.intervalKm,
          note: input.note?.trim() || undefined,
          updatedAt: nowIso(),
        };

        const record: MaintenanceRecord = {
          id: uid('rec'),
          motorcycleId: input.motorcycleId,
          type: input.type,
          date: input.date,
          odometer,
          note: input.note?.trim() || undefined,
          createdAt: nowIso(),
        };

        set({
          schedules: existing
            ? get().schedules.map(item =>
                item.id === existing.id ? schedule : item,
              )
            : [...get().schedules, schedule],
          records: [record, ...get().records].slice(0, MAX_RECORDS),
          odometers: {
            ...get().odometers,
            [input.motorcycleId]: Math.max(
              get().odometers[input.motorcycleId] ?? 0,
              odometer,
            ),
          },
        });

        return schedule;
      },

      removeSchedule: id =>
        set({
          schedules: get().schedules.filter(schedule => schedule.id !== id),
        }),

      removeRecord: id =>
        set({ records: get().records.filter(record => record.id !== id) }),

      clearForMotorcycle: motorcycleId => {
        const odometers = { ...get().odometers };
        delete odometers[motorcycleId];
        set({
          schedules: get().schedules.filter(
            schedule => schedule.motorcycleId !== motorcycleId,
          ),
          records: get().records.filter(
            record => record.motorcycleId !== motorcycleId,
          ),
          odometers,
        });
      },
    }),
    {
      name: 'speedbike.maintenance',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
