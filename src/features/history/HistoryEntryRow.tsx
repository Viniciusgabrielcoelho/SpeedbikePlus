import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Badge } from '../../components';
import type { HistoryEntry } from '../../types';
import { colors, radius, spacing, typography } from '../../theme';
import {
  formatEntryTime,
  HISTORY_TYPE_META,
  historyEntryIcon,
} from './historyMeta';

interface HistoryEntryRowProps {
  entry: HistoryEntry;
  divider?: boolean;
}

const TONE_BACKGROUND = {
  neutral: colors.surfaceAlt,
  success: colors.primaryMuted,
  warning: colors.warningMuted,
  danger: colors.dangerMuted,
  accent: colors.accentMuted,
} as const;

const TONE_FOREGROUND = {
  neutral: colors.muted,
  success: colors.primary,
  warning: colors.warning,
  danger: colors.danger,
  accent: colors.accent,
} as const;

export function HistoryEntryRow({ entry, divider = false }: HistoryEntryRowProps) {
  const meta = HISTORY_TYPE_META[entry.type];

  return (
    <View style={[styles.row, divider && styles.divider]}>
      <View
        style={[
          styles.iconWrap,
          { backgroundColor: TONE_BACKGROUND[meta.tone] },
        ]}>
        <MaterialCommunityIcons
          name={historyEntryIcon(entry)}
          size={22}
          color={TONE_FOREGROUND[meta.tone]}
        />
      </View>

      <View style={styles.content}>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={2}>
            {entry.title}
          </Text>
          <Text style={styles.time}>{formatEntryTime(entry.timestamp)}</Text>
        </View>
        {entry.description ? (
          <Text style={styles.description} numberOfLines={2}>
            {entry.description}
          </Text>
        ) : null}
        <Badge label={meta.label} tone={meta.tone} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  divider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: spacing.md,
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
    gap: spacing.xs,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  title: {
    ...typography.body,
    fontWeight: '600',
    flex: 1,
  },
  time: {
    ...typography.caption,
    fontVariant: ['tabular-nums'],
  },
  description: {
    ...typography.caption,
    lineHeight: 17,
  },
});
