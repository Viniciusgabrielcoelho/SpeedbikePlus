import { useCallback, useEffect, useState } from 'react';
import { AppState, PermissionsAndroid, Platform } from 'react-native';
import type { PermissionInfo, PermissionStatus } from './PermissionCard';

const POST_NOTIFICATIONS =
  (PermissionsAndroid.PERMISSIONS as Record<string, string>)
    .POST_NOTIFICATIONS ?? 'android.permission.POST_NOTIFICATIONS';

const isAndroid12Plus =
  Platform.OS === 'android' && Number(Platform.Version) >= 31;
const isAndroid13Plus =
  Platform.OS === 'android' && Number(Platform.Version) >= 33;

/** Definições fixas; o status é consultado no sistema. */
const PERMISSION_DEFINITIONS: Omit<PermissionInfo, 'status'>[] = [
  {
    id: 'bluetooth',
    title: 'Bluetooth',
    icon: 'bluetooth',
    description:
      'Precisamos acessar o Bluetooth do seu dispositivo para conectar ao módulo SpeedBike.',
    blockedMessage:
      'Você bloqueou o acesso ao bluetooth. Vá até as configurações para ativá-la.',
  },
  {
    id: 'location',
    title: 'Localização',
    icon: 'map-marker',
    description:
      'A localização ajuda a encontrar módulos SpeedBike por perto durante a busca.',
    blockedMessage:
      'Você bloqueou o acesso à localização. Vá até as configurações para ativá-la.',
  },
  {
    id: 'notifications',
    title: 'Notificações',
    icon: 'bell',
    description:
      'Avisamos sobre troca de marcha, bateria fraca e atualizações do módulo.',
    blockedMessage:
      'Você bloqueou as notificações. Vá até as configurações para ativá-las.',
  },
];

async function check(permission: string): Promise<boolean> {
  try {
    return await PermissionsAndroid.check(permission as never);
  } catch {
    return false;
  }
}

async function statusOf(id: string): Promise<PermissionStatus> {
  if (Platform.OS !== 'android') {
    return 'granted';
  }
  switch (id) {
    case 'bluetooth': {
      if (isAndroid12Plus) {
        const scan = await check(PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN);
        const connect = await check(
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
        );
        return scan && connect ? 'granted' : 'denied';
      }
      return (await check(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION))
        ? 'granted'
        : 'denied';
    }
    case 'location':
      return (await check(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION))
        ? 'granted'
        : 'denied';
    case 'notifications':
      if (isAndroid13Plus) {
        return (await check(POST_NOTIFICATIONS)) ? 'granted' : 'denied';
      }
      return 'granted';
    default:
      return 'denied';
  }
}

/**
 * Permissões reais do aparelho: consulta o sistema ao abrir o Painel e
 * sempre que o app volta ao primeiro plano (ex.: depois das configurações).
 */
export function usePermissions(): PermissionInfo[] {
  const [permissions, setPermissions] = useState<PermissionInfo[]>(() =>
    PERMISSION_DEFINITIONS.map(item => ({ ...item, status: 'denied' })),
  );

  const refresh = useCallback(async () => {
    const statuses = await Promise.all(
      PERMISSION_DEFINITIONS.map(item => statusOf(item.id)),
    );
    setPermissions(
      PERMISSION_DEFINITIONS.map((item, index) => ({
        ...item,
        status: statuses[index],
      })),
    );
  }, []);

  useEffect(() => {
    void refresh();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        void refresh();
      }
    });
    return () => subscription.remove();
  }, [refresh]);

  return permissions;
}
