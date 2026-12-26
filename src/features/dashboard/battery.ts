import { colors } from '../../theme';
import { clampPercent } from './format';

/**
 * Estimativa de carga a partir da tensão da bateria da moto (linha 12 V).
 * 11,8 V ~ vazia e 14,4 V ~ cheia/carregando.
 */
const EMPTY_VOLTAGE = 11.8;
const FULL_VOLTAGE = 14.4;
/** Queda estimada entre a linha da moto e a alimentação do módulo. */
const MODULE_DROP = 0.2;

export function voltageToPercent(voltage: number): number {
  if (!Number.isFinite(voltage) || voltage <= 0) {
    return 0;
  }
  const percent =
    ((voltage - EMPTY_VOLTAGE) / (FULL_VOLTAGE - EMPTY_VOLTAGE)) * 100;
  return clampPercent(percent);
}

/** O módulo é alimentado pela moto; a carga exibida é uma estimativa. */
export function moduleBatteryPercent(voltage: number): number {
  if (!Number.isFinite(voltage) || voltage <= 0) {
    return 0;
  }
  return voltageToPercent(voltage - MODULE_DROP);
}

export type BatteryHealth = 'Boa' | 'Atenção' | 'Crítica';

export function batteryHealth(voltage: number): BatteryHealth {
  if (voltage >= 12.6) {
    return 'Boa';
  }
  if (voltage >= 12.0) {
    return 'Atenção';
  }
  return 'Crítica';
}

/** Tom para o Badge. */
export function batteryHealthTone(
  health: BatteryHealth,
): 'success' | 'warning' | 'danger' {
  switch (health) {
    case 'Boa':
      return 'success';
    case 'Atenção':
      return 'warning';
    default:
      return 'danger';
  }
}

/** Tom para o StatTile (que não tem variante "success"). */
export function batteryStatTone(
  health: BatteryHealth,
): 'primary' | 'warning' | 'danger' {
  switch (health) {
    case 'Boa':
      return 'primary';
    case 'Atenção':
      return 'warning';
    default:
      return 'danger';
  }
}

export function batteryColor(health: BatteryHealth): string {
  switch (health) {
    case 'Boa':
      return colors.primary;
    case 'Atenção':
      return colors.warning;
    default:
      return colors.danger;
  }
}
