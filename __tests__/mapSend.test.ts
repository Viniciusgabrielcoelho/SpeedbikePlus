import {
  computeDelta,
  findSaturatedCells,
  restoreMapSnapshot,
  sendMapTune,
  type MapSendPort,
  type MapSendResult,
  type MapSendSession,
  type MapSendState,
} from '../src/features/maps/mapSend';

const CELL_COUNT = 45;
const SEGMENT_SIZE = 30;
const MODULE_INDEX = 1;

function makeCells(value = 100): number[] {
  return new Array(CELL_COUNT).fill(value);
}

interface HarnessState {
  connected: boolean;
  activeMapIndex: number | undefined;
  moduleCells: number[];
  /** Sobrescreve a leitura após a primeira gravação (simula divergência). */
  overrideAfterWrite?: number[];
  disconnectOnWrite: boolean;
  writeReturns: boolean;
  writeCount: number;
  hasWritten: boolean;
}

function createHarness(initial?: {
  moduleCells?: number[];
  activeMapIndex?: number;
}) {
  const state: HarnessState = {
    connected: true,
    activeMapIndex: initial?.activeMapIndex ?? MODULE_INDEX,
    moduleCells: initial?.moduleCells ?? makeCells(100),
    disconnectOnWrite: false,
    writeReturns: true,
    writeCount: 0,
    hasWritten: false,
  };
  const port: jest.Mocked<MapSendPort> = {
    isConnected: jest.fn(() => state.connected),
    readMap: jest.fn(async (_kind, segment) => {
      const source =
        state.hasWritten && state.overrideAfterWrite
          ? state.overrideAfterWrite
          : state.moduleCells;
      const start = (segment - 1) * SEGMENT_SIZE;
      return { dataRpm: source.slice(start, start + SEGMENT_SIZE) };
    }),
    writeMap: jest.fn(async (_kind, _currentMap, values) => {
      state.writeCount += 1;
      state.hasWritten = true;
      if (state.disconnectOnWrite) {
        state.connected = false;
      }
      if (!state.writeReturns) {
        return false;
      }
      state.moduleCells = [...values];
      return true;
    }),
  };
  const session: MapSendSession = {};
  const states: MapSendState[] = [];

  const send = (values: number[], baseline: number[]): Promise<MapSendResult> =>
    sendMapTune({
      port,
      moduleIndex: MODULE_INDEX,
      values,
      baseline,
      getActiveMapIndex: () => state.activeMapIndex,
      session,
      onProgress: snapshot => states.push(snapshot),
      onSessionChange: next => {
        Object.keys(session).forEach(key => delete session[Number(key)]);
        Object.assign(session, next);
      },
    });

  const restore = (
    snapshot: number[],
  ): Promise<MapSendResult> =>
    restoreMapSnapshot({
      port,
      moduleIndex: MODULE_INDEX,
      snapshot,
      getActiveMapIndex: () => state.activeMapIndex,
      session,
      onProgress: snapshotState => states.push(snapshotState),
      onSessionChange: next => {
        Object.keys(session).forEach(key => delete session[Number(key)]);
        Object.assign(session, next);
      },
    });

  return { state, port, session, states, send, restore };
}

describe('envio de acerto ao módulo', () => {
  it('envia duas vezes sem somar o delta duas vezes', async () => {
    const harness = createHarness({ moduleCells: makeCells(100) });
    const baseline = makeCells(10);
    const values = makeCells(12);

    const first = await harness.send(values, baseline);
    const firstCells = [...harness.state.moduleCells];
    const second = await harness.send(values, baseline);

    expect(first.status).toBe('success');
    expect(second.status).toBe('success');
    expect(second.alreadyApplied).toBe(true);
    expect(second.message).toContain('já aplicado');
    expect(firstCells).toEqual(makeCells(102));
    expect(harness.state.moduleCells).toEqual(firstCells);
    expect(harness.port.writeMap).toHaveBeenCalledTimes(1);
    expect(harness.port.writeMap).toHaveBeenCalledWith(
      'injection',
      MODULE_INDEX,
      makeCells(102),
    );
  });

  it('bloqueia quando o mapa de destino não está ativo no módulo', async () => {
    const harness = createHarness({ activeMapIndex: 2 });

    const result = await harness.send(makeCells(12), makeCells(10));

    expect(result.status).toBe('error');
    expect(result.code).toBe('inactive-destination');
    expect(result.message).toContain('inativo');
    expect(harness.port.readMap).not.toHaveBeenCalled();
    expect(harness.port.writeMap).not.toHaveBeenCalled();
  });

  it('bloqueia saturação e lista quantas e quais células estouram 0..155', async () => {
    const moduleCells = makeCells(150);
    moduleCells[7] = 5;
    const baseline = makeCells(10);
    const values = makeCells(10);
    values[2] = 20; // delta +10 -> 160
    values[7] = 0; // delta -10 -> -5

    expect(computeDelta(values, baseline)[2]).toBe(10);
    expect(findSaturatedCells(moduleCells, computeDelta(values, baseline))).toEqual([
      { index: 2, value: 160, bound: 'max' },
      { index: 7, value: -5, bound: 'min' },
    ]);

    const harness = createHarness({ moduleCells });
    const result = await harness.send(values, baseline);

    expect(result.status).toBe('error');
    expect(result.code).toBe('saturated');
    expect(result.saturated).toHaveLength(2);
    expect(result.message).toContain('2 célula(s)');
    expect(result.message).toContain('#3=160');
    expect(result.message).toContain('#8=-5');
    expect(harness.port.writeMap).not.toHaveBeenCalled();
    expect(harness.state.moduleCells).toEqual(moduleCells);
  });

  it('retorna erro na releitura divergente e restaura o snapshot mediante confirmação', async () => {
    const baseCells = makeCells(100);
    const harness = createHarness({ moduleCells: baseCells });
    harness.state.overrideAfterWrite = makeCells(99);

    const result = await harness.send(makeCells(12), makeCells(10));

    expect(result.status).toBe('error');
    expect(result.code).toBe('verify-divergence');
    expect(result.message).toContain('Releitura divergiu');
    expect(result.snapshot).toEqual(baseCells);
    expect(harness.port.writeMap).toHaveBeenCalledTimes(1);
    expect(harness.states[harness.states.length - 1].status).toBe('error');

    // A restauração só roda após confirmação explícita.
    harness.state.overrideAfterWrite = undefined;
    const restored = await harness.restore(result.snapshot!);

    expect(restored.status).toBe('success');
    expect(harness.port.writeMap).toHaveBeenCalledTimes(2);
    expect(harness.port.writeMap).toHaveBeenLastCalledWith(
      'injection',
      MODULE_INDEX,
      baseCells,
    );
    expect(harness.state.moduleCells).toEqual(baseCells);
  });

  it('retorna erro explícito se desconectar durante a gravação', async () => {
    const harness = createHarness({ moduleCells: makeCells(100) });
    harness.state.disconnectOnWrite = true;

    const result = await harness.send(makeCells(12), makeCells(10));

    expect(result.status).toBe('error');
    expect(result.code).toBe('disconnected');
    expect(result.message).toContain('desconectado');
    expect(harness.port.writeMap).toHaveBeenCalledTimes(1);
    expect(harness.states.every(state => state.status !== 'success')).toBe(true);
  });

  it('retorna erro se desconectar depois da gravação e antes da releitura', async () => {
    const harness = createHarness({ moduleCells: makeCells(100) });
    harness.port.writeMap.mockImplementationOnce(async () => {
      harness.state.moduleCells = makeCells(102);
      harness.state.connected = false;
      return true;
    });

    const result = await harness.send(makeCells(12), makeCells(10));

    expect(result.status).toBe('error');
    expect(result.code).toBe('disconnected');
    expect(result.message).toContain('desconectado');
    expect(result.snapshot).toEqual(makeCells(100));
  });
});
