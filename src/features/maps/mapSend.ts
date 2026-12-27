import { formatMapLabel } from '../cockpit/format';
import type { MapKind } from '../../services/ble/protocol';

export const MAP_MIN = 0;
export const MAP_MAX = 155;
const DEFAULT_SEGMENTS = 8;

export interface SaturatedCell {
  /** Índice da célula na matriz achatada (linha por linha, base 0). */
  index: number;
  value: number;
  bound: 'min' | 'max';
}

export interface MapSendSnapshot {
  /** Células lidas do destino antes do primeiro envio da sessão. */
  base: number[];
  /** Último valor gravado e confirmado neste destino. */
  applied: number[];
}

/** Snapshot por índice de mapa do módulo (0=Original, 1=Mapa 1, 2=Mapa 2). */
export type MapSendSession = Record<number, MapSendSnapshot>;

export type MapSendErrorCode =
  | 'disconnected'
  | 'inactive-destination'
  | 'size-mismatch'
  | 'saturated'
  | 'prewrite-divergence'
  | 'write-rejected'
  | 'verify-divergence'
  | 'error';

export interface MapSendState {
  status: 'idle' | 'sending' | 'success' | 'error';
  progress: number;
  message?: string;
  /** Snapshot anterior disponível para restauração mediante confirmação. */
  snapshot?: number[];
}

export interface MapSendResult {
  status: 'success' | 'error';
  message: string;
  code?: MapSendErrorCode;
  alreadyApplied?: boolean;
  saturated?: SaturatedCell[];
  snapshot?: number[];
}

/** Porta BLE mínima para envio e restauração de mapa. */
export interface MapSendPort {
  readMap: (
    kind: MapKind,
    index: number,
  ) => Promise<{ dataRpm: number[] } | null>;
  writeMap: (
    kind: MapKind,
    currentMap: number,
    values: number[],
  ) => Promise<boolean>;
  isConnected: () => boolean;
}

export interface SendMapTuneParams {
  port: MapSendPort;
  moduleIndex: number;
  values: readonly number[];
  baseline: readonly number[];
  getActiveMapIndex: () => number | undefined;
  session: MapSendSession;
  onProgress: (state: MapSendState) => void;
  onSessionChange?: (session: MapSendSession) => void;
  kind?: MapKind;
  segments?: number;
}

export interface RestoreSnapshotParams {
  port: MapSendPort;
  moduleIndex: number;
  snapshot: readonly number[];
  getActiveMapIndex: () => number | undefined;
  session: MapSendSession;
  onProgress: (state: MapSendState) => void;
  onSessionChange?: (session: MapSendSession) => void;
  kind?: MapKind;
  segments?: number;
}

class MapSendError extends Error {
  constructor(
    readonly code: MapSendErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'MapSendError';
  }
}

/** Delta do acerto do app sobre o mapa Original, sem corte. */
export function computeDelta(
  values: readonly number[],
  baseline: readonly number[],
): number[] {
  return values.map((value, index) =>
    Math.round(value) - Math.round(baseline[index] ?? 0),
  );
}

/** Células que sairiam da faixa 0..155 ao somar o delta à base. */
export function findSaturatedCells(
  base: readonly number[],
  delta: readonly number[],
): SaturatedCell[] {
  const saturated: SaturatedCell[] = [];
  delta.forEach((change, index) => {
    const value = Math.round((base[index] ?? 0) + change);
    if (value < MAP_MIN) {
      saturated.push({ index, value, bound: 'min' });
    } else if (value > MAP_MAX) {
      saturated.push({ index, value, bound: 'max' });
    }
  });
  return saturated;
}

export function formatSaturatedMessage(
  cells: readonly SaturatedCell[],
): string {
  const preview = cells
    .slice(0, 6)
    .map(cell => `#${cell.index + 1}=${cell.value}`)
    .join(', ');
  const more = cells.length > 6 ? ` (+${cells.length - 6})` : '';
  return `Gravação bloqueada: ${cells.length} célula(s) saem de 0..155 (${preview}${more}). Ajuste o acerto antes de enviar.`;
}

function sameCells(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

function diffCellIndices(
  a: readonly number[],
  b: readonly number[],
): number[] {
  const length = Math.min(a.length, b.length);
  const indices: number[] = [];
  for (let index = 0; index < length; index += 1) {
    if (a[index] !== b[index]) {
      indices.push(index);
    }
  }
  for (let index = length; index < Math.max(a.length, b.length); index += 1) {
    indices.push(index);
  }
  return indices;
}

function formatIndices(indices: readonly number[]): string {
  const preview = indices.slice(0, 6).map(index => `#${index + 1}`).join(', ');
  return indices.length > 6 ? `${preview} (+${indices.length - 6})` : preview;
}

/** Lê segmentos de 30 células e corta no total da grade do app. */
async function readAllSegments(
  port: MapSendPort,
  cellCount: number,
  kind: MapKind,
  segments: number,
): Promise<number[]> {
  const cells: number[] = [];
  for (
    let segment = 1;
    segment <= segments && cells.length < cellCount;
    segment += 1
  ) {
    if (!port.isConnected()) {
      throw new MapSendError(
        'disconnected',
        'Módulo desconectado durante a leitura do mapa.',
      );
    }
    const read = await port.readMap(kind, segment);
    if (!read || read.dataRpm.length === 0) {
      break;
    }
    cells.push(...read.dataRpm);
  }
  if (!port.isConnected()) {
    throw new MapSendError(
      'disconnected',
      'Módulo desconectado durante a leitura do mapa.',
    );
  }
  return cells.slice(0, cellCount);
}

function inactiveMessage(
  activeMapIndex: number | undefined,
  moduleIndex: number,
): string {
  return `Mapa de destino inativo no módulo (ativo: ${formatMapLabel(activeMapIndex)}, destino: ${formatMapLabel(moduleIndex)}). Ative o mapa de destino antes de gravar.`;
}

/**
 * Envia o acerto ao destino somente quando ele está ativo no módulo.
 *
 * O delta é sempre aplicado sobre o snapshot da sessão, nunca sobre a leitura
 * atual, para que um segundo envio não some o delta duas vezes. Saturação e
 * divergência de releitura bloqueiam o envio e nunca viram sucesso.
 */
export async function sendMapTune(
  params: SendMapTuneParams,
): Promise<MapSendResult> {
  const {
    port,
    moduleIndex,
    values,
    baseline,
    getActiveMapIndex,
    session,
    onProgress,
    onSessionChange,
    kind = 'injection',
    segments = DEFAULT_SEGMENTS,
  } = params;

  const finish = (
    state: MapSendState,
    result: MapSendResult,
  ): MapSendResult => {
    onProgress(state);
    return result;
  };
  const fail = (
    code: MapSendErrorCode,
    message: string,
    extra: Partial<MapSendResult> = {},
  ): MapSendResult =>
    finish(
      { status: 'error', progress: 0, message, snapshot: extra.snapshot },
      { status: 'error', code, message, ...extra },
    );

  try {
    if (!port.isConnected()) {
      return fail('disconnected', 'Conecte o módulo Speedbike para enviar o acerto.');
    }
    if (getActiveMapIndex() !== moduleIndex) {
      return fail(
        'inactive-destination',
        inactiveMessage(getActiveMapIndex(), moduleIndex),
      );
    }
    if (values.length === 0 || values.length !== baseline.length) {
      return fail(
        'size-mismatch',
        `Tamanho incompatível: app ${values.length} células, referência ${baseline.length}. Nada foi gravado.`,
      );
    }

    onProgress({
      status: 'sending',
      progress: 0.15,
      message: 'Lendo mapa ativo do módulo...',
    });
    const current = await readAllSegments(port, values.length, kind, segments);
    if (current.length !== values.length) {
      return fail(
        'size-mismatch',
        `Tamanho incompatível: app ${values.length} células, módulo ${current.length}. Nada foi gravado.`,
      );
    }

    const delta = computeDelta(values, baseline);
    const previous = session[moduleIndex];
    const base = previous ? previous.base : current;
    const saturated = findSaturatedCells(base, delta);
    if (saturated.length > 0) {
      return fail('saturated', formatSaturatedMessage(saturated), { saturated });
    }
    const target = base.map(
      (value, index) => Math.round(value) + delta[index],
    );

    const alreadyAppliedMessage =
      'Acerto já aplicado; nenhuma gravação necessária.';
    if (previous) {
      if (sameCells(current, previous.applied)) {
        if (sameCells(previous.applied, target)) {
          return finish(
            { status: 'success', progress: 1, message: alreadyAppliedMessage },
            {
              status: 'success',
              message: alreadyAppliedMessage,
              alreadyApplied: true,
            },
          );
        }
      } else if (!sameCells(current, previous.base)) {
        return fail(
          'prewrite-divergence',
          `O mapa do módulo divergiu do snapshot da sessão em ${diffCellIndices(current, previous.applied).length} célula(s) antes da gravação. Nada foi gravado; restaure o snapshot anterior se desejar.`,
          { snapshot: [...previous.base] },
        );
      }
    }

    if (sameCells(current, target)) {
      onSessionChange?.({
        ...session,
        [moduleIndex]: { base: [...base], applied: [...target] },
      });
      return finish(
        { status: 'success', progress: 1, message: alreadyAppliedMessage },
        {
          status: 'success',
          message: alreadyAppliedMessage,
          alreadyApplied: true,
        },
      );
    }

    if (getActiveMapIndex() !== moduleIndex) {
      return fail(
        'inactive-destination',
        inactiveMessage(getActiveMapIndex(), moduleIndex),
      );
    }
    if (!port.isConnected()) {
      return fail(
        'disconnected',
        'Módulo desconectado antes da gravação; nada foi gravado.',
        { snapshot: previous ? [...previous.base] : undefined },
      );
    }

    onProgress({
      status: 'sending',
      progress: 0.55,
      message: 'Gravando acerto no módulo...',
    });
    const ok = await port.writeMap(kind, moduleIndex, target);
    if (!ok) {
      return fail('write-rejected', 'O módulo recusou a gravação do mapa.', {
        snapshot: [...base],
      });
    }
    if (!port.isConnected()) {
      return fail(
        'disconnected',
        'Módulo desconectado durante a gravação; a confirmação não foi possível. Reconecte e restaure o snapshot anterior se desejar.',
        { snapshot: [...base] },
      );
    }

    onProgress({
      status: 'sending',
      progress: 0.85,
      message: 'Relendo para conferir...',
    });
    const verify = await readAllSegments(port, values.length, kind, segments);
    if (!sameCells(verify, target)) {
      const snapshot = [...base];
      onSessionChange?.({
        ...session,
        [moduleIndex]: { base: snapshot, applied: [...target] },
      });
      return fail(
        'verify-divergence',
        `Releitura divergiu em ${diffCellIndices(verify, target).length} célula(s) (${formatIndices(diffCellIndices(verify, target))}). A gravação não foi confirmada; restaure o snapshot anterior se desejar.`,
        { snapshot },
      );
    }

    onSessionChange?.({
      ...session,
      [moduleIndex]: { base: [...base], applied: [...target] },
    });
    return finish(
      {
        status: 'success',
        progress: 1,
        message: 'Acerto gravado e confirmado no módulo.',
      },
      {
        status: 'success',
        message: 'Acerto gravado e confirmado no módulo.',
      },
    );
  } catch (cause) {
    const message =
      cause instanceof Error
        ? cause.message
        : 'Falha ao enviar o acerto ao módulo.';
    const disconnected =
      !port.isConnected() ||
      (cause instanceof MapSendError && cause.code === 'disconnected');
    return fail(
      disconnected
        ? 'disconnected'
        : cause instanceof MapSendError
          ? cause.code
          : 'error',
      disconnected
        ? `Módulo desconectado durante a gravação: ${message}`
        : message,
      { snapshot: session[moduleIndex]?.base },
    );
  }
}

/** Restaura o snapshot anterior no módulo, com releitura obrigatória. */
export async function restoreMapSnapshot(
  params: RestoreSnapshotParams,
): Promise<MapSendResult> {
  const {
    port,
    moduleIndex,
    snapshot,
    getActiveMapIndex,
    session,
    onProgress,
    onSessionChange,
    kind = 'injection',
    segments = DEFAULT_SEGMENTS,
  } = params;

  const finish = (
    state: MapSendState,
    result: MapSendResult,
  ): MapSendResult => {
    onProgress(state);
    return result;
  };
  const fail = (code: MapSendErrorCode, message: string): MapSendResult =>
    finish({ status: 'error', progress: 0, message }, { status: 'error', code, message });

  try {
    if (!port.isConnected()) {
      return fail('disconnected', 'Reconecte o módulo antes de restaurar o snapshot.');
    }
    if (getActiveMapIndex() !== moduleIndex) {
      return fail(
        'inactive-destination',
        inactiveMessage(getActiveMapIndex(), moduleIndex),
      );
    }
    const invalid = findSaturatedCells(snapshot, new Array(snapshot.length).fill(0));
    if (invalid.length > 0) {
      return fail('size-mismatch', 'Snapshot inválido: células fora de 0..155.');
    }

    onProgress({
      status: 'sending',
      progress: 0.5,
      message: 'Restaurando snapshot anterior no módulo...',
    });
    const ok = await port.writeMap(kind, moduleIndex, [...snapshot]);
    if (!ok) {
      return fail('write-rejected', 'O módulo recusou a restauração do snapshot.');
    }
    if (!port.isConnected()) {
      return fail(
        'disconnected',
        'Módulo desconectado durante a restauração; releitura não foi possível.',
      );
    }

    const verify = await readAllSegments(port, snapshot.length, kind, segments);
    if (!sameCells(verify, snapshot)) {
      return fail(
        'verify-divergence',
        `Restauração não confirmada pela releitura (${diffCellIndices(verify, snapshot).length} célula(s) divergentes).`,
      );
    }

    onSessionChange?.({
      ...session,
      [moduleIndex]: { base: [...snapshot], applied: [...snapshot] },
    });
    const message = 'Snapshot anterior restaurado e confirmado no módulo.';
    return finish(
      { status: 'success', progress: 1, message },
      { status: 'success', message },
    );
  } catch (cause) {
    const message =
      cause instanceof Error
        ? cause.message
        : 'Falha ao restaurar o snapshot anterior.';
    return fail(
      cause instanceof MapSendError ? cause.code : 'error',
      !port.isConnected()
        ? `Módulo desconectado durante a restauração: ${message}`
        : message,
    );
  }
}
