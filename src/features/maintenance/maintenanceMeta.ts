import type { BadgeTone } from '../../components';
import { colors } from '../../theme';
import type {
  MaintenanceSchedule,
  MaintenanceStatus,
  MaintenanceTypeId,
} from './types';

export interface MaintenanceTypeMeta {
  id: MaintenanceTypeId;
  label: string;
  shortLabel: string;
  icon: string;
  intervalKm: number;
  intervalMonths: number;
  hint: string;
}

export const MAINTENANCE_TYPES: MaintenanceTypeMeta[] = [
  {
    id: 'oil',
    label: 'Óleo',
    shortLabel: 'óleo',
    icon: 'oil',
    intervalKm: 3000,
    intervalMonths: 6,
    hint: 'Troca do óleo do motor',
  },
  {
    id: 'sparkPlug',
    label: 'Velas de ignição',
    shortLabel: 'velas',
    icon: 'flash',
    intervalKm: 12000,
    intervalMonths: 24,
    hint: 'Verificação e troca das velas',
  },
  {
    id: 'brakes',
    label: 'Freios',
    shortLabel: 'freios',
    icon: 'shield-check-outline',
    intervalKm: 6000,
    intervalMonths: 12,
    hint: 'Pastilhas, lonas e fluido',
  },
  {
    id: 'chain',
    label: 'Relação',
    shortLabel: 'relação',
    icon: 'link-variant',
    intervalKm: 8000,
    intervalMonths: 12,
    hint: 'Corrente, pinhão e coroa',
  },
  {
    id: 'filters',
    label: 'Filtros',
    shortLabel: 'filtros',
    icon: 'air-filter',
    intervalKm: 9000,
    intervalMonths: 12,
    hint: 'Filtro de ar e de óleo',
  },
  {
    id: 'valves',
    label: 'Válvulas',
    shortLabel: 'válvulas',
    icon: 'engine',
    intervalKm: 12000,
    intervalMonths: 24,
    hint: 'Ajuste da folga das válvulas',
  },
  {
    id: 'lubrication',
    label: 'Lubrificação',
    shortLabel: 'lubrificação',
    icon: 'water',
    intervalKm: 1000,
    intervalMonths: 3,
    hint: 'Corrente, cabos e pontos móveis',
  },
];

export function maintenanceType(type: MaintenanceTypeId): MaintenanceTypeMeta {
  return (
    MAINTENANCE_TYPES.find(item => item.id === type) ?? MAINTENANCE_TYPES[0]
  );
}

export const STATUS_META: Record<
  MaintenanceStatus,
  { label: string; tone: BadgeTone; color: string; icon: string }
> = {
  ok: {
    label: 'Em dia',
    tone: 'success',
    color: colors.primary,
    icon: 'check-circle-outline',
  },
  soon: {
    label: 'Próxima',
    tone: 'warning',
    color: colors.warning,
    icon: 'clock-alert-outline',
  },
  overdue: {
    label: 'Vencida',
    tone: 'danger',
    color: colors.danger,
    icon: 'alert-circle-outline',
  },
};

export const MAINTENANCE_TIPS: string[] = [
  'Velas desgastadas afetam consumo e desempenho da sua moto.',
  'Filtros vencidos afetam desempenho e consumo da sua moto.',
  'A relação da sua moto precisa de atenção para evitar desgaste excessivo.',
  'Freios são itens de segurança: revise-os mesmo que estejam funcionando bem.',
  'O ajuste correto das válvulas mantém o motor eficiente e silencioso.',
  'Sua moto está próxima da troca de óleo. Agende a troca para preservar o motor.',
  'Calibre os pneus semanalmente: é rápido e melhora consumo e segurança.',
  'Lubrifique a corrente a cada 500 km, principalmente depois de chuva.',
];

const DAY_MS = 24 * 60 * 60 * 1000;
const SOON_KM = 500;
const SOON_DAYS = 30;

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}`;
}

export function todayIsoDate(): string {
  return toIsoDate(new Date());
}

/** Converte YYYY-MM-DD em Date local (meio-dia para evitar fuso/DST). */
export function parseIsoDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) {
    return new Date();
  }
  return new Date(year, month - 1, day, 12);
}

export function formatIsoDate(value: string): string {
  return parseIsoDate(value).toLocaleDateString('pt-BR');
}

export function formatOdometer(value: number): string {
  return Math.round(value).toLocaleString('pt-BR');
}

export function addMonths(isoDate: string, months: number): string {
  const date = parseIsoDate(isoDate);
  const day = date.getDate();
  const target = new Date(date.getFullYear(), date.getMonth() + months, 1);
  const lastDay = new Date(
    target.getFullYear(),
    target.getMonth() + 1,
    0,
  ).getDate();
  target.setDate(Math.min(day, lastDay));
  return toIsoDate(target);
}

export function daysUntil(isoDate: string, reference: Date = new Date()): number {
  const target = parseIsoDate(isoDate);
  const start = new Date(
    reference.getFullYear(),
    reference.getMonth(),
    reference.getDate(),
  );
  return Math.round((target.getTime() - start.getTime()) / DAY_MS);
}

export function scheduleStatus(
  schedule: MaintenanceSchedule,
  currentOdometer: number,
  reference: Date = new Date(),
): MaintenanceStatus {
  const daysLeft = daysUntil(schedule.nextDate, reference);
  const kmLeft = schedule.nextOdometer - currentOdometer;
  if (daysLeft <= 0 || kmLeft <= 0) {
    return 'overdue';
  }
  if (daysLeft <= SOON_DAYS || kmLeft <= SOON_KM) {
    return 'soon';
  }
  return 'ok';
}

export function scheduleProgress(
  schedule: MaintenanceSchedule,
  currentOdometer: number,
  reference: Date = new Date(),
): number {
  const totalKm = schedule.nextOdometer - schedule.lastOdometer;
  const doneKm = currentOdometer - schedule.lastOdometer;
  const kmProgress = totalKm > 0 ? doneKm / totalKm : 0;

  const start = parseIsoDate(schedule.lastDate).getTime();
  const end = parseIsoDate(schedule.nextDate).getTime();
  const timeProgress =
    end > start ? (reference.getTime() - start) / (end - start) : 0;

  return Math.min(1, Math.max(0, Math.max(kmProgress, timeProgress)));
}

export function remainingKm(
  schedule: MaintenanceSchedule,
  currentOdometer: number,
): number {
  return Math.max(0, schedule.nextOdometer - currentOdometer);
}

export function remainingDays(
  schedule: MaintenanceSchedule,
  reference: Date = new Date(),
): number {
  return Math.max(0, daysUntil(schedule.nextDate, reference));
}

/** Máscara dd/mm/aaaa aplicada enquanto o usuário digita. */
export function maskDateInput(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) {
    return digits;
  }
  if (digits.length <= 4) {
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  }
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/** Converte dd/mm/aaaa em YYYY-MM-DD, ou null se a data for inválida. */
export function parseBrDate(value: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
  if (!match) {
    return null;
  }
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return toIsoDate(date);
}
