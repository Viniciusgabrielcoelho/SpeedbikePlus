/**
 * Modelo de view puro do cronômetro de arrancada.
 * Speedbike+ · React Native/TypeScript · app-only.
 *
 * Toda formatação e seleção de melhor tempo ficam aqui. A UI apenas renderiza
 * strings e chama ações — não conhece cálculo, limites nem interpolação.
 */

import {
  UNKNOWN_VALUE,
  formatOrUnknown,
} from '../telemetry/contract';
import {
  DRAG_LIMITATION_TEXT,
  DRAG_MODES,
  liveDragElapsedMs,
  type DragEngineState,
  type DragMode,
  type DragPass,
  type DragPhase,
} from './engine';
import { bestDragTimes } from './store';

export const REACTION_DISCLAIMER =
  'Tempo de reação aproximado (GPS + salto de RPM/TPS)';

export const MODE_LABELS: Record<DragMode, string> = {
  '0-60': '0–60 km/h',
  '0-100': '0–100 km/h',
  reaction: 'Tempo de reação',
};

export type DragSignal = 'idle' | 'wait' | 'green' | 'running';

export interface DragPassView {
  id: string;
  dateTimeLabel: string;
  modeLabel: string;
  timeLabel: string;
  reactionLabel: string;
  s0to30Label: string;
  s0to60Label: string;
  maxSpeedLabel: string;
  maxRpmLabel: string;
  engineTempLabel: string;
  activeMapLabel: string;
  gpsAccuracyLabel: string;
  isBest: boolean;
}

export interface DragResultView extends DragPassView {
  limitationText: string;
  accuracyNote: string;
}

export interface DragTimerActions {
  setMode: (mode: DragMode) => void;
  arm: () => void;
  cancel: () => void;
  deletePass: (id: string) => void;
  clearHistory: () => void;
}

export interface DragTimerViewState {
  mode: DragMode;
  phase: DragPhase;
  signal: DragSignal;
  headline: string;
  subline: string;
  armButtonLabel: string;
  canArm: boolean;
  armHint: string;
  speedLabel: string;
  rpmLabel: string;
  accuracyLabel: string;
  elapsedLabel: string;
  reactionLabel: string;
  s0to30Label: string;
  s0to60Label: string;
  cancellationMessage: string | null;
  lastResult: DragResultView | null;
  bestTimes: Record<DragMode, string>;
  history: DragPassView[];
  limitationText: string;
  reactionDisclaimer: string;
  actions: DragTimerActions;
}

export function formatDragSeconds(
  ms: number | null | undefined,
  digits = 2,
): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) {
    return UNKNOWN_VALUE;
  }
  return `${(ms / 1000).toFixed(digits)} s`;
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) {
    return UNKNOWN_VALUE;
  }
  return date.toLocaleString('pt-BR');
}

function formatSensor(
  value: number | null | undefined,
  suffix: string,
  digits = 0,
): string {
  const formatted = formatOrUnknown(value, digits);
  return formatted === UNKNOWN_VALUE ? UNKNOWN_VALUE : `${formatted} ${suffix}`;
}

export function buildPassView(
  pass: DragPass,
  bestMs: number | null,
): DragPassView {
  const isBest =
    bestMs !== null &&
    (pass.mode === 'reaction' ? pass.reactionMs : pass.elapsedMs) === bestMs;
  return {
    id: pass.id,
    dateTimeLabel: formatDateTime(pass.recordedAtIso),
    modeLabel: MODE_LABELS[pass.mode],
    timeLabel: formatDragSeconds(
      pass.mode === 'reaction' ? pass.reactionMs : pass.elapsedMs,
    ),
    reactionLabel: formatDragSeconds(pass.reactionMs),
    s0to30Label: formatDragSeconds(pass.partials.s0to30Ms),
    s0to60Label: formatDragSeconds(pass.partials.s0to60Ms),
    maxSpeedLabel: formatSensor(pass.maxSpeedKmh, 'km/h', 1),
    maxRpmLabel: formatSensor(pass.maxRpm, 'RPM'),
    engineTempLabel: formatSensor(pass.engineTempC, '°C'),
    activeMapLabel: formatOrUnknown(pass.activeMapId),
    gpsAccuracyLabel: formatSensor(pass.gpsAccuracyM, 'm', 1),
    isBest,
  };
}

function signalForPhase(phase: DragPhase): DragSignal {
  switch (phase) {
    case 'green':
      return 'green';
    case 'running':
      return 'running';
    case 'armed':
    case 'waiting':
      return 'wait';
    default:
      return 'idle';
  }
}

export function buildDragTimerView(
  state: DragEngineState,
  passes: readonly DragPass[],
  nowMonoMs: number,
  actions: DragTimerActions,
  canArm: boolean,
  armHint: string,
): DragTimerViewState {
  const best = bestDragTimes(passes);
  const bestTimes: Record<DragMode, string> = {
    '0-60': formatDragSeconds(best['0-60']),
    '0-100': formatDragSeconds(best['0-100']),
    reaction: formatDragSeconds(best.reaction),
  };

  const lastResult: DragResultView | null = state.lastResult
    ? {
        ...buildPassView(
          state.lastResult,
          best[state.lastResult.mode],
        ),
        limitationText: DRAG_LIMITATION_TEXT,
        accuracyNote: REACTION_DISCLAIMER,
      }
    : null;

  let headline = UNKNOWN_VALUE;
  let subline = armHint;
  switch (state.phase) {
    case 'idle':
      headline = UNKNOWN_VALUE;
      break;
    case 'armed':
      headline = 'AGUARDE A LARGADA';
      subline = 'Acelere para iniciar a medição';
      break;
    case 'waiting':
      headline = 'AGUARDE O VERDE';
      subline = 'Sair antes do verde invalida a passagem';
      break;
    case 'green':
      headline = 'VALE!';
      subline = REACTION_DISCLAIMER;
      break;
    case 'running':
      headline = formatDragSeconds(liveDragElapsedMs(state, nowMonoMs));
      subline = DRAG_LIMITATION_TEXT;
      break;
    case 'finished':
      headline = lastResult?.timeLabel ?? UNKNOWN_VALUE;
      subline = state.mode === 'reaction'
        ? `${DRAG_LIMITATION_TEXT} · ${REACTION_DISCLAIMER}`
        : DRAG_LIMITATION_TEXT;
      break;
    case 'cancelled':
      headline = UNKNOWN_VALUE;
      subline = state.cancellation?.message ?? 'Passagem cancelada';
      break;
  }

  const armButtonLabel =
    state.phase === 'idle'
      ? `ARMAR ${MODE_LABELS[state.mode]}`
      : state.phase === 'finished' || state.phase === 'cancelled'
        ? 'NOVA TENTATIVA'
        : 'EM ANDAMENTO';

  const history: DragPassView[] = passes.map(pass =>
    buildPassView(pass, best[pass.mode]),
  );

  return {
    mode: state.mode,
    phase: state.phase,
    signal: signalForPhase(state.phase),
    headline,
    subline,
    armButtonLabel,
    canArm: state.phase === 'idle' && canArm,
    armHint,
    speedLabel: formatSensor(state.previousSample?.gpsSpeedKmh, 'km/h', 1),
    rpmLabel: formatSensor(state.previousSample?.rpm, 'RPM'),
    accuracyLabel: formatSensor(state.lastAccuracyM, 'm', 1),
    elapsedLabel:
      state.phase === 'running' || state.phase === 'finished'
        ? formatDragSeconds(
            state.phase === 'finished'
              ? state.lastResult?.elapsedMs
              : liveDragElapsedMs(state, nowMonoMs),
          )
        : UNKNOWN_VALUE,
    reactionLabel: formatDragSeconds(state.reactionMs),
    s0to30Label: formatDragSeconds(state.partials.s0to30Ms),
    s0to60Label: formatDragSeconds(state.partials.s0to60Ms),
    cancellationMessage: state.cancellation?.message ?? null,
    lastResult,
    bestTimes,
    history,
    limitationText: DRAG_LIMITATION_TEXT,
    reactionDisclaimer: REACTION_DISCLAIMER,
    actions,
  };
}

export const DRAG_MODE_ORDER: readonly DragMode[] = DRAG_MODES;
