import { useEffect, useRef } from 'react';
import { bleService } from '../../services/ble';
import { useHistoryStore } from '../../store/useHistoryStore';
import { useSettingsStore } from '../../store/useSettingsStore';

const COOLDOWN_MS = 15_000;

/**
 * Registra no Histórico quando o motor atinge a faixa de corte do Two Step,
 * para diagnosticar "moto sem força" sem alterar nenhum comando do módulo.
 */
export function useTwoStepCutLog(): void {
  const lastLoggedAt = useRef(0);

  useEffect(() => {
    const offTelemetry = bleService.onTelemetry(telemetry => {
      const { settings } = useSettingsStore.getState();
      if (!settings.twoStep.enabled) {
        return;
      }
      if (telemetry.rpm < settings.twoStep.rpm - 50) {
        return;
      }
      const now = Date.now();
      if (now - lastLoggedAt.current < COOLDOWN_MS) {
        return;
      }
      lastLoggedAt.current = now;
      const parts = [
        `${Math.round(telemetry.rpm)} RPM`,
        `limite ${settings.twoStep.rpm} RPM`,
      ];
      if (telemetry.temperature > 0) {
        parts.push(`${Math.round(telemetry.temperature)} °C`);
      }
      if (telemetry.battery > 0) {
        parts.push(`${telemetry.battery.toFixed(1)} V`);
      }
      useHistoryStore.getState().addEntry({
        type: 'command',
        title: 'Faixa de corte (Two Step)',
        description: parts.join(' · '),
      });
    });

    const offConnection = bleService.onConnectionChange(() => {
      lastLoggedAt.current = 0;
    });

    return () => {
      offTelemetry();
      offConnection();
    };
  }, []);
}
