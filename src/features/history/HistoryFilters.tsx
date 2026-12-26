import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { colors, radius, spacing, typography } from '../../theme';
import {
  HISTORY_FILTERS,
  type HistoryFilter,
} from './historyMeta';

interface HistoryFiltersProps {
  active: HistoryFilter;
  counts: Record<HistoryFilter, number>;
  onChange: (filter: HistoryFilter) => void;
}

export function HistoryFilters({
  active,
  counts,
  onChange,
}: HistoryFiltersProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}>
      {HISTORY_FILTERS.map(filter => {
        const isActive = filter.id === active;
        const count = counts[filter.id];
        return (
          <Pressable
            key={filter.id}
            accessibilityRole="button"
            accessibilityState={{ selected: isActive }}
            onPress={() => onChange(filter.id)}
            style={({ pressed }) => [
              styles.chip,
              isActive && styles.chipActive,
              pressed && styles.pressed,
            ]}>
            <Text style={[styles.label, isActive && styles.labelActive]}>
              {filter.label}
            </Text>
            <Text style={[styles.count, isActive && styles.countActive]}>
              {count}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: spacing.sm,
    paddingVertical: 2,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  label: {
    ...typography.caption,
    color: colors.muted,
  },
  labelActive: {
    color: colors.primary,
    fontWeight: '600',
  },
  count: {
    ...typography.caption,
    color: colors.muted,
    fontVariant: ['tabular-nums'],
  },
  countActive: {
    color: colors.primary,
  },
  pressed: {
    opacity: 0.75,
  },
});
