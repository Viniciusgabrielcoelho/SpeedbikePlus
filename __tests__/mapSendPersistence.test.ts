import { sendMapTune, type MapSendPort } from '../src/features/maps/mapSend';

const mockBackingStore = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockBackingStore.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockBackingStore.set(key, value);
    }),
    removeItem: jest.fn(async (key: string) => {
      mockBackingStore.delete(key);
    }),
  },
}));

function makeCells(value: number): number[] {
  return new Array(45).fill(value);
}

function createPort(initialModuleCells: number[]) {
  let moduleCells = [...initialModuleCells];
  const port: jest.Mocked<MapSendPort> = {
    isConnected: jest.fn(() => true),
    readMap: jest.fn(async (_kind, segment) => {
      const start = (segment - 1) * 30;
      return { dataRpm: moduleCells.slice(start, start + 30) };
    }),
    writeMap: jest.fn(async (_kind, _currentMap, values) => {
      moduleCells = [...values];
      return true;
    }),
  };
  return {
    port,
    getModuleCells: () => moduleCells,
  };
}

describe('mapSendSession persistido após reiniciar o app', () => {
  beforeEach(() => {
    mockBackingStore.clear();
    jest.resetModules();
  });

  it('reidrata a sessão do AsyncStorage e não soma o delta duas vezes após restart', async () => {
    const { port, getModuleCells } = createPort(makeCells(100));
    const baseline = makeCells(10);
    const values = makeCells(12);

    // Primeira execução do app: envia acerto e persiste mapSendSession.
    let useMapsStoreFirst: typeof import('../src/store/useMapsStore').useMapsStore;
    jest.isolateModules(() => {
      useMapsStoreFirst = require('../src/store/useMapsStore').useMapsStore;
    });
    const firstStore = useMapsStoreFirst!;
    await firstStore.persist.rehydrate();

    const first = await sendMapTune({
      port,
      moduleIndex: 1,
      values,
      baseline,
      getActiveMapIndex: () => 1,
      session: firstStore.getState().mapSendSession,
      onProgress: () => undefined,
      onSessionChange: next => firstStore.getState().setMapSendSession(next),
    });
    expect(first.status).toBe('success');
    expect(getModuleCells()).toEqual(makeCells(102));
    expect(port.writeMap).toHaveBeenCalledTimes(1);
    expect(mockBackingStore.get('speedbike.maps')).toBeDefined();

    // Simula fechar e abrir o app do zero (módulo recarregado, só AsyncStorage sobrevive).
    let useMapsStoreRestarted: typeof import('../src/store/useMapsStore').useMapsStore;
    jest.isolateModules(() => {
      useMapsStoreRestarted = require('../src/store/useMapsStore').useMapsStore;
    });
    const restartedStore = useMapsStoreRestarted!;
    await restartedStore.persist.rehydrate();

    const second = await sendMapTune({
      port,
      moduleIndex: 1,
      values,
      baseline,
      getActiveMapIndex: () => 1,
      session: restartedStore.getState().mapSendSession,
      onProgress: () => undefined,
      onSessionChange: next =>
        restartedStore.getState().setMapSendSession(next),
    });

    expect(second.status).toBe('success');
    expect(second.alreadyApplied).toBe(true);
    expect(getModuleCells()).toEqual(makeCells(102));
    expect(port.writeMap).toHaveBeenCalledTimes(1);
  });

  it('resetMaps limpa também o mapSendSession persistido', async () => {
    const { useMapsStore } = require('../src/store/useMapsStore');
    await useMapsStore.persist.rehydrate();
    useMapsStore.getState().setMapSendSession({
      1: { base: makeCells(100), applied: makeCells(102) },
    });
    expect(useMapsStore.getState().mapSendSession[1]).toBeDefined();

    useMapsStore.getState().resetMaps();
    expect(useMapsStore.getState().mapSendSession).toEqual({});
  });
});
