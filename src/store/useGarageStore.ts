import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { nowIso, uid } from '../utils/id';

/** Moto cadastrada na garagem, com apelido e modelo escolhido pelo piloto. */
export interface GarageMotorcycle {
  id: string;
  nickname: string;
  brand: string;
  model: string;
  year?: number;
  plate?: string;
  isPrimary: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MotorcycleInput {
  nickname: string;
  model: string;
  year?: number;
  plate?: string;
}

interface GarageState {
  motorcycles: GarageMotorcycle[];
  addMotorcycle: (input: MotorcycleInput) => string;
  updateMotorcycle: (id: string, input: MotorcycleInput) => void;
  removeMotorcycle: (id: string) => void;
  setPrimary: (id: string) => void;
}

export const useGarageStore = create<GarageState>()(
  persist(
    (set, get) => ({
      motorcycles: [],

      addMotorcycle: input => {
        const timestamp = nowIso();
        const motorcycle: GarageMotorcycle = {
          id: uid('moto'),
          nickname: input.nickname.trim(),
          brand: 'Honda',
          model: input.model.trim(),
          year: input.year,
          plate: input.plate?.trim()
            ? input.plate.trim().toUpperCase()
            : undefined,
          // A primeira moto cadastrada vira a principal automaticamente.
          isPrimary: get().motorcycles.length === 0,
          createdAt: timestamp,
          updatedAt: timestamp,
        };
        set({ motorcycles: [...get().motorcycles, motorcycle] });
        return motorcycle.id;
      },

      updateMotorcycle: (id, input) => {
        set({
          motorcycles: get().motorcycles.map(motorcycle =>
            motorcycle.id === id
              ? {
                  ...motorcycle,
                  nickname: input.nickname.trim(),
                  model: input.model.trim(),
                  year: input.year,
                  plate: input.plate?.trim()
                    ? input.plate.trim().toUpperCase()
                    : undefined,
                  updatedAt: nowIso(),
                }
              : motorcycle,
          ),
        });
      },

      removeMotorcycle: id => {
        const current = get().motorcycles;
        const removed = current.find(motorcycle => motorcycle.id === id);
        const remaining = current.filter(motorcycle => motorcycle.id !== id);
        set({
          motorcycles:
            removed?.isPrimary && remaining.length > 0
              ? remaining.map((motorcycle, index) =>
                  index === 0 ? { ...motorcycle, isPrimary: true } : motorcycle,
                )
              : remaining,
        });
      },

      setPrimary: id => {
        if (!get().motorcycles.some(motorcycle => motorcycle.id === id)) {
          return;
        }
        set({
          motorcycles: get().motorcycles.map(motorcycle => ({
            ...motorcycle,
            isPrimary: motorcycle.id === id,
          })),
        });
      },
    }),
    {
      name: 'speedbike.garage',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
