import { useCallback, useEffect, useRef, useState } from 'react';
import { bleService } from '../../services/ble';
import { useDeviceStore } from '../../store/useDeviceStore';
import { useHistoryStore } from '../../store/useHistoryStore';
import { useSettingsStore } from '../../store/useSettingsStore';

/**
 * Sessão BLE do painel: assina telemetria/conexão, expõe ações de
 * conectar/desconectar e mantém o último módulo para reconexão rápida.
 */
export function useBleSession() {
  const device = useDeviceStore(state => state.device);
  const lastDevice = useDeviceStore(state => state.lastDevice);
  const lastConnectedAt = useDeviceStore(state => state.lastConnectedAt);
  const telemetry = useDeviceStore(state => state.telemetry);
  const setConnectedDevice = useDeviceStore(state => state.setConnectedDevice);
  const setTelemetry = useDeviceStore(state => state.setTelemetry);
  const resetTelemetry = useDeviceStore(state => state.resetTelemetry);
  const addEntry = useHistoryStore(state => state.addEntry);

  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastResponse, setLastResponse] = useState<string | null>(null);
  const [moduleAuthRequired, setModuleAuthRequired] = useState(false);
  const [authenticatingModule, setAuthenticatingModule] = useState(false);
  const authTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleAuthCheck = useCallback(() => {
    if (authTimer.current) {
      clearTimeout(authTimer.current);
    }
    authTimer.current = setTimeout(() => {
      authTimer.current = null;
      if (
        bleService.isConnected() &&
        !bleService.hasRecentTelemetry(4000)
      ) {
        setModuleAuthRequired(true);
      }
    }, 3500);
  }, []);

  useEffect(() => {
    const offTelemetry = bleService.onTelemetry(setTelemetry);
    const offConnection = bleService.onConnectionChange((connected, info) => {
      setConnectedDevice(connected ? info : null);
      if (!connected) {
        if (authTimer.current) {
          clearTimeout(authTimer.current);
          authTimer.current = null;
        }
        resetTelemetry();
        setLastResponse(null);
        setModuleAuthRequired(false);
        return;
      }
      // Vale para qualquer caminho de conexão (Painel ou Dispositivos):
      // se a telemetria não começar, o módulo pode exigir senha.
      scheduleAuthCheck();
    });
    return () => {
      offTelemetry();
      offConnection();
      if (authTimer.current) {
        clearTimeout(authTimer.current);
        authTimer.current = null;
      }
    };
  }, [resetTelemetry, scheduleAuthCheck, setConnectedDevice, setTelemetry]);

  const connect = useCallback(
    async (deviceId: string): Promise<boolean> => {
      setConnecting(true);
      setError(null);
      setModuleAuthRequired(false);
      try {
        const info = await bleService.connect(deviceId);
        setConnectedDevice(info);
        addEntry({
          type: 'connection',
          title: 'Módulo conectado',
          description: info.name,
          deviceId: info.id,
        });
        // Senha já guardada: autentica sem pedir de novo.
        const saved = useSettingsStore.getState().modulePassword;
        if (saved) {
          try {
            await bleService.authenticate(saved);
          } catch {
            // Se a senha guardada falhar, o modal abaixo pede de novo.
          }
        }
        // Sem telemetria em alguns segundos: pede a senha (se ainda não).
        scheduleAuthCheck();
        return true;
      } catch (cause) {
        setError(
          cause instanceof Error
            ? cause.message
            : 'Falha ao conectar ao módulo.',
        );
        return false;
      } finally {
        setConnecting(false);
      }
    },
    [addEntry, scheduleAuthCheck, setConnectedDevice],
  );

  /** Fecha o pedido de senha do módulo sem autenticar. */
  const dismissModuleAuth = useCallback(() => setModuleAuthRequired(false), []);

  /** Abre o pedido de senha do módulo manualmente. */
  const requestModuleAuth = useCallback(
    () => setModuleAuthRequired(true),
    [],
  );

  /** Envia a senha do módulo quando ele exige autenticação para a telemetria. */
  const submitModulePassword = useCallback(
    async (password: string): Promise<boolean> => {
      setAuthenticatingModule(true);
      setError(null);
      try {
        const ok = await bleService.authenticate(password);
        if (ok) {
          // Guarda para reconectar sem digitar de novo.
          useSettingsStore.getState().setModulePassword(password);
          setModuleAuthRequired(false);
          addEntry({
            type: 'command',
            title: 'Módulo autenticado',
            description: 'Senha aceita; telemetria liberada.',
          });
        } else {
          setError('Senha recusada pelo módulo. Confira e tente novamente.');
        }
        return ok;
      } catch (cause) {
        setError(
          cause instanceof Error
            ? cause.message
            : 'Falha ao enviar a senha ao módulo.',
        );
        return false;
      } finally {
        setAuthenticatingModule(false);
      }
    },
    [addEntry],
  );

  /** Reconecta ao último módulo conhecido (usado pelo botão "Conectar"). */
  const connectLast = useCallback(async (): Promise<boolean> => {
    const target = lastDevice ?? device;
    if (!target) {
      return false;
    }
    // O endereço BLE do módulo é aleatório e muda a cada conexão: procura
    // pelo nome antes de conectar ao id antigo.
    try {
      const found = await bleService.scan(4000);
      const match =
        found.find(item => item.name === target.name) ??
        (found.length === 1 ? found[0] : undefined);
      if (match) {
        return connect(match.id);
      }
      if (found.length > 1) {
        setError('Mais de um módulo encontrado. Escolha um na lista.');
        return false;
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Falha ao buscar o módulo. Tente "Conectar a outro dispositivo".',
      );
      return false;
    }
    return connect(target.id);
  }, [connect, device, lastDevice]);

  const disconnect = useCallback(async () => {
    setError(null);
    setModuleAuthRequired(false);
    try {
      await bleService.disconnect();
      setConnectedDevice(null);
      resetTelemetry();
      addEntry({ type: 'connection', title: 'Módulo desconectado' });
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Falha ao desconectar.',
      );
    }
  }, [addEntry, resetTelemetry, setConnectedDevice]);

  const ping = useCallback(async () => {
    try {
      const response = await bleService.sendCommand({ type: 'ping' });
      setLastResponse(response.message);
      addEntry({ type: 'command', title: 'Ping', description: response.message });
    } catch (cause) {
      setLastResponse(
        cause instanceof Error ? cause.message : 'Falha ao enviar comando.',
      );
    }
  }, [addEntry]);

  const clearError = useCallback(() => setError(null), []);

  return {
    device,
    lastDevice,
    lastConnectedAt,
    telemetry,
    transportName: bleService.transportName,
    connected: Boolean(device) && bleService.isConnected(),
    connecting,
    error,
    lastResponse,
    moduleAuthRequired,
    authenticatingModule,
    connect,
    connectLast,
    disconnect,
    ping,
    submitModulePassword,
    dismissModuleAuth,
    requestModuleAuth,
    clearError,
  };
}
