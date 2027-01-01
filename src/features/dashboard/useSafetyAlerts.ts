import { useEffect, useRef } from 'react';
import { bleService } from '../../services/ble';
import { useAlertsStore, type ActiveAlert } from '../../store/useAlertsStore';
import { useHistoryStore } from '../../store/useHistoryStore';

const COOLDOWN_MS = 60_000;

// Histerese: entra no alerta num limiar, só sai bem abaixo dele.
const TEMP_WARN_ON = 95;
const TEMP_WARN_OFF = 87;
const TEMP_DANGER_ON = 105;
const TEMP_DANGER_OFF = 97;
const VOLT_WARN_ON = 11.6;
const VOLT_WARN_OFF = 12.2;
const VOLT_DANGER_ON = 11.2;
const VOLT_DANGER_OFF = 11.8;

/**
 * Monitora temperatura do motor e tensão da bateria em tempo real,
 * registrando alertas no Histórico e expondo um banner não intrusivo.
 */
export function useSafetyAlerts(): void {
  const state = useRef({
    tempLevel: 'ok' as 'ok' | 'warning' | 'danger',
    voltLevel: 'ok' as 'ok' | 'warning' | 'danger',
    lastTempAt: 0,
    lastVoltAt: 0,
    lastUiAt: 0,
  });

  useEffect(() => {
    const offTelemetry = bleService.onTelemetry(telemetry => {
      const current = state.current;
      const temp = telemetry.temperature;
      const volt = telemetry.battery;

      let tempLevel = current.tempLevel;
      if (tempLevel === 'danger') {
        if (temp < TEMP_DANGER_OFF) {
          tempLevel = temp >= TEMP_WARN_ON ? 'warning' : 'ok';
        }
      } else if (tempLevel === 'warning') {
        if (temp >= TEMP_DANGER_ON) {
          tempLevel = 'danger';
        } else if (temp < TEMP_WARN_OFF) {
          tempLevel = 'ok';
        }
      } else if (temp >= TEMP_DANGER_ON) {
        tempLevel = 'danger';
      } else if (temp >= TEMP_WARN_ON) {
        tempLevel = 'warning';
      }

      let voltLevel = current.voltLevel;
      if (volt > 0) {
        if (voltLevel === 'danger') {
          if (volt >= VOLT_DANGER_OFF) {
            voltLevel = volt <= VOLT_WARN_ON ? 'warning' : 'ok';
          }
        } else if (voltLevel === 'warning') {
          if (volt <= VOLT_DANGER_ON) {
            voltLevel = 'danger';
          } else if (volt >= VOLT_WARN_OFF) {
            voltLevel = 'ok';
          }
        } else if (volt <= VOLT_DANGER_ON) {
          voltLevel = 'danger';
        } else if (volt <= VOLT_WARN_ON) {
          voltLevel = 'warning';
        }
      }

      const now = Date.now();
      const prevTempLevel = current.tempLevel;
      const prevVoltLevel = current.voltLevel;
      const tempEscalated = prevTempLevel === 'warning' && tempLevel === 'danger';
      const voltEscalated = prevVoltLevel === 'warning' && voltLevel === 'danger';
      const withinThrottle = now - current.lastUiAt < 500;

      // Commita histerese em todo tick, antes do throttle. Retornar antes de
      // commitar perdia transições entre ticks e deixava o estado defasado.
      current.tempLevel = tempLevel;
      current.voltLevel = voltLevel;

      // Escalação warning -> danger fura o throttle e o cooldown.
      if (withinThrottle && !tempEscalated && !voltEscalated) {
        return;
      }
      current.lastUiAt = now;

      let alert: ActiveAlert | null = null;
      const pickAlert = (candidate: ActiveAlert) => {
        if (
          !alert ||
          (candidate.severity === 'danger' && alert.severity !== 'danger')
        ) {
          alert = candidate;
        }
      };

      if (
        tempLevel !== 'ok' &&
        tempLevel !== prevTempLevel &&
        (tempEscalated || now - current.lastTempAt >= COOLDOWN_MS)
      ) {
        current.lastTempAt = now;
        const severity = tempLevel === 'danger' ? 'danger' : 'warning';
        useHistoryStore.getState().addEntry({
          type: 'maintenance',
          title:
            severity === 'danger'
              ? 'Superaquecimento do motor'
              : 'Temperatura alta do motor',
          description: `${Math.round(temp)} °C · limite ${TEMP_WARN_ON} °C`,
        });
        pickAlert({
          kind: 'temperature',
          severity,
          message: `Motor a ${Math.round(temp)} °C`,
        });
      }

      if (
        voltLevel !== 'ok' &&
        voltLevel !== prevVoltLevel &&
        (voltEscalated || now - current.lastVoltAt >= COOLDOWN_MS)
      ) {
        current.lastVoltAt = now;
        const severity = voltLevel === 'danger' ? 'danger' : 'warning';
        useHistoryStore.getState().addEntry({
          type: 'maintenance',
          title:
            severity === 'danger' ? 'Tensão crítica da bateria' : 'Bateria baixa',
          description: `${volt.toFixed(1)} V · verifique carga e alternador`,
        });
        pickAlert({
          kind: 'battery',
          severity,
          message: `Bateria a ${volt.toFixed(1)} V`,
        });
      }

      const active = useAlertsStore.getState().active;
      if (alert) {
        useAlertsStore.getState().setActive(alert);
      } else if (
        tempLevel === 'ok' &&
        voltLevel === 'ok' &&
        active !== null
      ) {
        useAlertsStore.getState().setActive(null);
      }
    });

    const offConnection = bleService.onConnectionChange(connected => {
      state.current.lastTempAt = 0;
      state.current.lastVoltAt = 0;
      if (!connected) {
        state.current.tempLevel = 'ok';
        state.current.voltLevel = 'ok';
        useAlertsStore.getState().setActive(null);
      }
    });

    return () => {
      offTelemetry();
      offConnection();
      useAlertsStore.getState().setActive(null);
    };
  }, []);
}