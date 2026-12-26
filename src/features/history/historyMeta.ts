import type { BadgeTone } from '../../components';
import type { HistoryEntry, HistoryEntryType } from '../../types';

export type HistoryFilter = 'all' | HistoryEntryType;

export interface HistoryTypeMeta {
  label: string;
  icon: string;
  tone: BadgeTone;
}

export const HISTORY_TYPE_META: Record<HistoryEntryType, HistoryTypeMeta> =
  {
    connection: {
      label: 'Conexão',
      icon: 'bluetooth-connect',
      tone: 'success',
    },
    command: { label: 'Comando', icon: 'tune-variant', tone: 'neutral' },
    map: { label: 'Mapa', icon: 'map-marker-path', tone: 'warning' },
    security: {
      label: 'Segurança',
      icon: 'shield-lock-outline',
      tone: 'danger',
    },
    maintenance: {
      label: 'Manutenção',
      icon: 'wrench-outline',
      tone: 'success',
    },
  };

export const HISTORY_FILTERS: Array<{ id: HistoryFilter; label: string }> = [
  { id: 'all', label: 'Todos' },
  { id: 'connection', label: 'Conexão' },
  { id: 'map', label: 'Mapa' },
  { id: 'command', label: 'Comando' },
  { id: 'security', label: 'Segurança' },
  { id: 'maintenance', label: 'Manutenção' },
];

/**
 * O tipo do evento define o ícone base, mas o título diferencia ações
 * parecidas (conectar x desconectar, bloquear x desbloquear, etc.).
 */
export function historyEntryIcon(entry: HistoryEntry): string {
  const title = entry.title.toLowerCase();

  switch (entry.type) {
    case 'connection':
      return title.includes('desconect') ? 'bluetooth-off' : 'bluetooth-connect';
    case 'map':
      return 'map-marker-path';
    case 'command':
      if (title.includes('atualiz')) {
        return 'update';
      }
      if (title.includes('acerto') || title.includes('envio')) {
        return 'send';
      }
      return 'tune-variant';
    case 'security':
      return title.includes('desbloq')
        ? 'lock-open-variant-outline'
        : 'shield-lock-outline';
    case 'maintenance':
      return 'wrench-outline';
  }
}

export function entryCountByType(
  entries: HistoryEntry[],
): Record<HistoryFilter, number> {
  const counts: Record<HistoryFilter, number> = {
    all: entries.length,
    connection: 0,
    command: 0,
    map: 0,
    security: 0,
    maintenance: 0,
  };
  entries.forEach(entry => {
    counts[entry.type] += 1;
  });
  return counts;
}

export interface HistoryDayGroup {
  key: string;
  label: string;
  entries: HistoryEntry[];
}

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    '0',
  )}-${String(date.getDate()).padStart(2, '0')}`;
}

function dayLabel(date: Date): string {
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  const key = dayKey(date);
  if (key === dayKey(today)) {
    return 'Hoje';
  }
  if (key === dayKey(yesterday)) {
    return 'Ontem';
  }
  return date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

/** Agrupa os eventos (já ordenados do mais recente) por dia. */
export function groupEntriesByDay(entries: HistoryEntry[]): HistoryDayGroup[] {
  const groups: HistoryDayGroup[] = [];

  entries.forEach(entry => {
    const date = new Date(entry.timestamp);
    const key = dayKey(date);
    const last = groups[groups.length - 1];
    if (last && last.key === key) {
      last.entries.push(entry);
    } else {
      groups.push({ key, label: dayLabel(date), entries: [entry] });
    }
  });

  return groups;
}

export function formatEntryTime(timestamp: string): string {
  return new Date(timestamp).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}
