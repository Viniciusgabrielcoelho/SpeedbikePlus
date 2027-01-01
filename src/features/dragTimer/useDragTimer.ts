/**
 * Hook do cronômetro de arrancada: liga fluxo único de telemetria à máquina
 * pura e expõe só o modelo de view para a UI.
 * Speedbike+ · React Native/TypeScript · app-only.
 *
 * Sem `setState` por frame: atualizações de UI limitadas a 10 Hz e imediatas
 * em mudanças de fase. Nenhum comando é enviado ao módulo BLE.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  formatOrUnknown,
  monotonicNowMs,
  type TelemetrySample,
} from '../telemetry/contract';
import { subscribeTelemetrySample } from '../telemetry/telemetryStream';
import { nowIso, uid } from '../../utils/id';
import {
  DEFAULT_DRAG_CONFIG,
  advanceDrag,
  armDrag,
  canArmDrag,
  cancelDrag,
  createDragState,
  setDragMode,
  tickDrag,
  type DragEngineState,
  type DragMode,
} from './engine';
import { useDragTimerStore } from './store';
import {
  buildDragTimerView,
  type DragTimerActions,
  type DragTimerViewState,
} from './viewModel';

const UI_INTERVAL_MS = 100;

function makePassMeta(): { id: string; recordedAtIso: string } {
  return { id: uid('drag'), recordedAtIso: nowIso() };
}

function randomReactionWaitMs(): number {
  const cfg = DEFAULT_DRAG_CONFIG;
  return (
    cfg.reactionWaitMinMs +
    Math.random() * (cfg.reactionWaitMaxMs - cfg.reactionWaitMinMs)
  );
}

function armHintFor(state: DragEngineState, nowMonoMs: number): string {
  const cfg = DEFAULT_DRAG_CONFIG;
  if (state.lastSampleMonoMs === null || nowMonoMs - state.lastSampleMonoMs > cfg.maxGpsGapMs) {
    return 'Aguardando GPS do celular';
  }
  if (
    state.lastAccuracyM !== null &&
    state.lastAccuracyM > cfg.maxGpsAccuracyM
  ) {
    return `GPS precisa ≤ ${cfg.maxGpsAccuracyM} m (atual ${formatOrUnknown(state.lastAccuracyM, 1)} m)`;
  }
  if (state.stillSinceMonoMs === null) {
    return `Pare a moto por ${cfg.armHoldMs / 1000} s com GPS ≤ ${cfg.maxGpsAccuracyM} m`;
  }
  const remainingMs = cfg.armHoldMs - (nowMonoMs - state.stillSinceMonoMs);
  if (remainingMs > 0) {
    return `Mantenha parado: ${(remainingMs / 1000).toFixed(1)} s`;
  }
  return 'Parado com GPS preciso — pronto para armar';
}

function isActivePhase(state: DragEngineState): boolean {
  return (
    state.phase === 'armed' ||
    state.phase === 'waiting' ||
    state.phase === 'green' ||
    state.phase === 'running'
  );
}

export function useDragTimer(): DragTimerViewState {
  const passes = useDragTimerStore(s => s.passes);
  const engineRef = useRef<DragEngineState>(createDragState());
  const lastPublishMonoRef = useRef<number>(Number.NEGATIVE_INFINITY);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  const publishRef = useRef<(force: boolean) => void>(() => undefined);
  const actionsRef = useRef<DragTimerActions>({
    setMode: () => undefined,
    arm: () => undefined,
    cancel: () => undefined,
    deletePass: () => undefined,
    clearHistory: () => undefined,
  });

  const [view, setView] = useState<DragTimerViewState>(() =>
    buildDragTimerView(
      engineRef.current,
      useDragTimerStore.getState().passes,
      monotonicNowMs(),
      actionsRef.current,
      false,
      armHintFor(engineRef.current, monotonicNowMs()),
    ),
  );

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const handleTick = useCallback(() => {
    timerRef.current = null;
    if (!mountedRef.current) {
      return;
    }
    const now = monotonicNowMs();
    const result = tickDrag(engineRef.current, now, DEFAULT_DRAG_CONFIG);
    engineRef.current = result.state;
    publishRef.current(result.event !== 'none');
    if (isActivePhase(engineRef.current)) {
      timerRef.current = setTimeout(handleTick, UI_INTERVAL_MS);
    }
  }, []);

  const ensureTimer = useCallback(() => {
    if (timerRef.current === null && isActivePhase(engineRef.current)) {
      timerRef.current = setTimeout(handleTick, UI_INTERVAL_MS);
    }
  }, [handleTick]);

  const publish = useCallback((force: boolean) => {
    if (!mountedRef.current) {
      return;
    }
    const now = monotonicNowMs();
    if (!force && now - lastPublishMonoRef.current < UI_INTERVAL_MS) {
      return;
    }
    lastPublishMonoRef.current = now;
    const state = engineRef.current;
    setView(
      buildDragTimerView(
        state,
        useDragTimerStore.getState().passes,
        now,
        actionsRef.current,
        canArmDrag(state, now, DEFAULT_DRAG_CONFIG),
        armHintFor(state, now),
      ),
    );
  }, []);

  publishRef.current = publish;

  const actions: DragTimerActions = {
    setMode: useCallback(
      (mode: DragMode) => {
        engineRef.current = setDragMode(engineRef.current, mode);
        stopTimer();
        ensureTimer();
        publish(true);
      },
      [ensureTimer, publish, stopTimer],
    ),
    arm: useCallback(() => {
      const now = monotonicNowMs();
      const next = armDrag(
        engineRef.current,
        now,
        randomReactionWaitMs(),
        DEFAULT_DRAG_CONFIG,
      );
      if (next.phase === engineRef.current.phase) {
        publish(true);
        return;
      }
      engineRef.current = next;
      ensureTimer();
      publish(true);
    }, [ensureTimer, publish]),
    cancel: useCallback(() => {
      engineRef.current = cancelDrag(engineRef.current, monotonicNowMs());
      stopTimer();
      publish(true);
    }, [publish, stopTimer]),
    deletePass: useCallback(
      (id: string) => {
        useDragTimerStore.getState().deletePass(id);
        publish(true);
      },
      [publish],
    ),
    clearHistory: useCallback(() => {
      useDragTimerStore.getState().clearHistory();
      publish(true);
    }, [publish]),
  };
  actionsRef.current = actions;

  useEffect(() => {
    mountedRef.current = true;
    const unsubscribe = subscribeTelemetrySample((sample: TelemetrySample) => {
      const result = advanceDrag(
        engineRef.current,
        sample,
        DEFAULT_DRAG_CONFIG,
        makePassMeta,
      );
      engineRef.current = result.state;
      if (result.event === 'finished' && result.state.lastResult) {
        useDragTimerStore.getState().recordPass(result.state.lastResult);
      }
      ensureTimer();
      publish(result.event !== 'none');
    });
    return () => {
      mountedRef.current = false;
      stopTimer();
      unsubscribe();
    };
  }, [ensureTimer, publish, stopTimer]);

  useEffect(() => {
    publish(true);
  }, [passes, publish]);

  return view;
}
