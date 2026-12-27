import { useCallback, useEffect, useRef, useState } from 'react';
import { bleService } from '../../services/ble';
import type { DeviceInfo } from '../../types';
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
  /** Geração local da sessão: invalida timers e respostas de conexões antigas. */
  const authGeneration = useRef(0);
  const authDeviceId = useRef<string | null>(null);

  const cancelAuthCheck = useCallback(() => {
    if (authTimer.current) {
      clearTimeout(authTimer.current);
      authTimer.current = null;
    }
  }, []);

  const invalidateAuthCheck = useCallback(() => {
    cancelAuthCheck();
    authGeneration.current += 1;
    authDeviceId.current = null;
  }, [cancelAuthCheck]);

  const trySavedPassword = useCallback(async (): Promise<boolean> => {
    const saved = useSettingsStore.getState().modulePassword;
    if (!saved) {
      return false;
    }
    try {
      return await bleService.authenticate(saved);
    } catch {
      return false;
    }
  }, []);

  /**
   * Avalia a necessidade de senha em qualquer caminho de conexão (Painel ou
   * Dispositivos). Prefere a resposta explícita do protocolo (TFWX [10]);
   * o timer por silêncio só roda se essa resposta não estiver disponível.
   */
  const beginAuthEvaluation = useCallback(
    (info: DeviceInfo) => {
      invalidateAuthCheck();
      const generation = authGeneration.current;
      const deviceId = info.id;
      authDeviceId.current = deviceId;
      setModuleAuthRequired(false);

      const isCurrentSession = () =>
        authGeneration.current === generation &&
        authDeviceId.current === deviceId &&
        bleService.isConnected();

      const scheduleSilenceFallback = () => {
        cancelAuthCheck();
        authTimer.current = setTimeout(() => {
          authTimer.current = null;
          if (isCurrentSession() && !bleService.hasRecentTelemetry(4000)) {
            setModuleAuthRequired(true);
          }
        }, 3500);
      };

      void (async () => {
        let required: boolean | null = null;
        try {
          required = await bleService.checkPasswordRequired();
        } catch {
          // Resposta explícita indisponível: tenta a senha salva antes de
          // recorrer à inferência por silêncio.
        }
        if (!isCurrentSession()) {
          return;
        }

        if (required === null) {
          if (await trySavedPassword()) {
            if (!isCurrentSession()) {
              return;
            }
            setModuleAuthRequired(false);
            return;
          }
          scheduleSilenceFallback();
          return;
        }

        if (required) {
          // Senha salva aceita não deve reabrir o modal; se o módulo ainda
          // exigir autenticação depois dela, o modal continua necessário.
          if (await trySavedPassword()) {
            if (!isCurrentSession()) {
              return;
            }
            try {
              const stillRequired = await bleService.checkPasswordRequired();
              if (isCurrentSession()) {
                setModuleAuthRequired(stillRequired);
              }
            } catch {
              setModuleAuthRequired(false);
            }
            return;
          }
        }
        setModuleAuthRequired(required);
      })();
    },
    [cancelAuthCheck, invalidateAuthCheck, trySavedPassword],
  );

  useEffect(() => {
    const offTelemetry = bleService.onTelemetry(setTelemetry);
    const offConnection = bleService.onConnectionChange((connected, info) => {
      setConnectedDevice(connected ? info : null);
      if (!connected || !info) {
        invalidateAuthCheck();
        resetTelemetry();
        setLastResponse(null);
        setModuleAuthRequired(false);
        return;
      }
      beginAuthEvaluation(info);
    });
    return () => {
      offTelemetry();
      offConnection();
      invalidateAuthCheck();
    };
  }, [
    beginAuthEvaluation,
    invalidateAuthCheck,
    resetTelemetry,
    setConnectedDevice,
    setTelemetry,
  ]);

  const connect = useCallback(
    async (deviceId: string): Promise<boolean> => {
      setConnecting(true);
      setError(null);
      invalidateAuthCheck();
      setModuleAuthRequired(false);
      // A telemetria da conexão anterior não pode validar a nova sessão.
      bleService.clearRecentTelemetry?.();
      const generationBeforeConnect = authGeneration.current;
      try {
        const info = await bleService.connect(deviceId);
        setConnectedDevice(info);
        addEntry({
          type: 'connection',
          title: 'Módulo conectado',
          description: info.name,
          deviceId: info.id,
        });
        // Transports sem evento de conexão ainda passam pela mesma avaliação.
        if (authGeneration.current === generationBeforeConnect) {
          beginAuthEvaluation(info);
        }
        return true;
      } catch (cause) {
        invalidateAuthCheck();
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
    [
      addEntry,
      beginAuthEvaluation,
      invalidateAuthCheck,
      setConnectedDevice,
    ],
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
    invalidateAuthCheck();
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
  }, [addEntry, invalidateAuthCheck, resetTelemetry, setConnectedDevice]);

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
