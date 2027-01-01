import { useEffect, useRef } from 'react';
import { bleService } from '../../services/ble';
import { useAlertsStore, type ActiveAlert } from '../../store/useAlertsStore';
import { useHistoryStore } from '../../store/useHistoryStore';
import {
  createEngineHealthState,
  evaluateEngineHealth,
  pickHighestAlert,
} from '../engineHealth/evaluate';
import { useEngineHealthStore } from '../engineHealth/store';
import type {
  EngineAlertCandidate,
  EngineChannel,
  EngineHealthEvaluatorState,
} from '../engineHealth/types';
import { subscribeTelemetrySample } from '../telemetry/telemetryStream';

const CHANNELS: readonly EngineChannel[] = [
  'temperature',
  'duty',
  'batteryLow',
  'batteryOver',
];

const UI_UPDATE_INTERVAL_MS = 500;
const SNAPSHOT_INTERVAL_MS = 250;

/**
 * Monitora saúde do motor reaproveitando o único sistema de alertas do app
 * (`useAlertsStore` + `useHistoryStore`). Sem throttle que perca histerese:
 * todo frame atualiza o avaliador puro; só a publicação na UI é limitada.
 */
export function useSafetyAlerts(): void {
  const state = useRef<EngineHealthEvaluatorState>(createEngineHealthState());
  const lastCandidates = useRef<
    Partial<Record<EngineChannel, EngineAlertCandidate>>
  >({});
  const lastUiAt = useRef(0);
  const lastSnapshotAt = useRef(0);
  const lastLevels = useRef('');
  const lastActiveMessage = useRef<string | null>(null);

  useEffect(() => {
    const offTelemetry = subscribeTelemetrySample(sample => {
      const limits = useEngineHealthStore.getState().limits;
      const result = evaluateEngineHealth(state.current, sample, limits);
      state.current = result.state;

      const store = useEngineHealthStore.getState();
      if (result.events.length > 0) {
        store.applyEventDeltas(result.events);
      }
      if (result.sensorEvents.length > 0) {
        store.applySensorDeltas(result.sensorEvents);
      }

      for (const candidate of result.emitted) {
        lastCandidates.current[candidate.channel] = candidate;
        useHistoryStore.getState().addEntry({
          type: 'maintenance',
          title: candidate.historyTitle,
          description: candidate.historyDescription,
        });
      }

      const now = Date.now();
      const activeCandidates: EngineAlertCandidate[] = [];
      for (const channel of CHANNELS) {
        if (result.snapshot.levels[channel] !== 'ok') {
          const cached = lastCandidates.current[channel];
          if (cached) {
            activeCandidates.push(cached);
          }
        } else {
          delete lastCandidates.current[channel];
        }
      }
      const highest = pickHighestAlert(activeCandidates);
      const active: ActiveAlert | null = highest ? highest.alert : null;
      const message = active
        ? `${active.kind}:${active.severity}:${active.message}`
        : null;

      const levels = CHANNELS.map(ch => result.snapshot.levels[ch]).join(',');
      if (
        result.emitted.length > 0 ||
        levels !== lastLevels.current ||
        now - lastSnapshotAt.current >= SNAPSHOT_INTERVAL_MS
      ) {
        lastSnapshotAt.current = now;
        lastLevels.current = levels;
        store.setSnapshot(result.snapshot);
      }

      // Publica na UI no máximo a cada 500 ms, mas sem perder níveis internos
      // nem escalações warning -> danger (que já furam o cooldown no avaliador).
      if (
        message !== lastActiveMessage.current &&
        (highest?.severity === 'danger' || now - lastUiAt.current >= UI_UPDATE_INTERVAL_MS)
      ) {
        lastUiAt.current = now;
        lastActiveMessage.current = message;
        useAlertsStore.getState().setActive(active);
      }
    });

    const offConnection = bleService.onConnectionChange(connected => {
      if (!connected) {
        state.current = createEngineHealthState();
        lastCandidates.current = {};
        lastActiveMessage.current = null;
        lastLevels.current = '';
        useEngineHealthStore.getState().setSnapshot(null);
        useAlertsStore.getState().setActive(null);
      }
    });

    return () => {
      offTelemetry();
      offConnection();
      state.current = createEngineHealthState();
      lastCandidates.current = {};
      lastActiveMessage.current = null;
      useAlertsStore.getState().setActive(null);
    };
  }, []);
}
