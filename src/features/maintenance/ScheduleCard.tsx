import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Badge, Card } from '../../components';
import { colors, radius, spacing, typography } from '../../theme';
import {
  formatIsoDate,
  formatOdometer,
  maintenanceType,
  remainingDays,
  remainingKm,
  scheduleProgress,
  scheduleStatus,
  STATUS_META,
} from './maintenanceMeta';
import type { MaintenanceSchedule } from './types';

interface ScheduleCardProps {
  schedule: MaintenanceSchedule;
  currentOdometer: number;
  onRemind: () => void;
  onRemove: () => void;
}

export function ScheduleCard({
  schedule,
  currentOdometer,
  onRemind,
  onRemove,
}: ScheduleCardProps) {
  const meta = maintenanceType(schedule.type);
  const status = scheduleStatus(schedule, currentOdometer);
  const statusMeta = STATUS_META[status];
  const progress = scheduleProgress(schedule, currentOdometer);
  const kmLeft = remainingKm(schedule, currentOdometer);
  const daysLeft = remainingDays(schedule);

  const daysText =
    status === 'overdue'
      ? 'vencida'
      : daysLeft === 0
        ? 'hoje'
        : `em ${daysLeft} dia${daysLeft > 1 ? 's' : ''}`;
  const kmText =
    status === 'overdue'
      ? 'vencida'
      : kmLeft === 0
        ? 'agora'
        : `faltam ${formatOdometer(kmLeft)} km`;

  return (
    <Card>
      <View style={styles.header}>
        <View
          style={[
            styles.iconWrap,
            { backgroundColor: colors.surfaceAlt },
          ]}>
          <MaterialCommunityIcons
            name={meta.icon}
            size={24}
            color={statusMeta.color}
          />
        </View>
        <View style={styles.info}>
          <Text style={styles.title}>{meta.label}</Text>
          <Text style={styles.hint}>{meta.hint}</Text>
        </View>
        <Badge label={statusMeta.label} tone={statusMeta.tone} />
      </View>

      <View style={styles.progressTrack}>
        <View
          style={[
            styles.progressFill,
            {
              width: `${Math.round(progress * 100)}%` as `${number}%`,
              backgroundColor: statusMeta.color,
            },
          ]}
        />
      </View>

      <View style={styles.details}>
        <View style={styles.detailRow}>
          <MaterialCommunityIcons
            name="calendar-clock"
            size={16}
            color={colors.muted}
          />
          <Text style={styles.detailText}>
            Próxima: {formatIsoDate(schedule.nextDate)}
          </Text>
          <Text style={[styles.detailStrong, { color: statusMeta.color }]}>
            {daysText}
          </Text>
        </View>
        <View style={styles.detailRow}>
          <MaterialCommunityIcons
            name="speedometer"
            size={16}
            color={colors.muted}
          />
          <Text style={styles.detailText}>
            Aos {formatOdometer(schedule.nextOdometer)} km
          </Text>
          <Text style={[styles.detailStrong, { color: statusMeta.color }]}>
            {kmText}
          </Text>
        </View>
        <View style={styles.detailRow}>
          <MaterialCommunityIcons
            name="wrench-outline"
            size={16}
            color={colors.muted}
          />
          <Text style={styles.detailText}>
            Última: {formatIsoDate(schedule.lastDate)} •{' '}
            {formatOdometer(schedule.lastOdometer)} km
          </Text>
        </View>
      </View>

      {schedule.note ? (
        <Text style={styles.note} numberOfLines={2}>
          “{schedule.note}”
        </Text>
      ) : null}

      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Simular lembrete de ${meta.label}`}
          onPress={onRemind}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
          <MaterialCommunityIcons
            name="bell-outline"
            size={17}
            color={colors.primary}
          />
          <Text style={[styles.actionLabel, { color: colors.primary }]}>
            Lembrar
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remover ${meta.label} da agenda`}
          onPress={onRemove}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
          <MaterialCommunityIcons
            name="trash-can-outline"
            size={17}
            color={colors.danger}
          />
          <Text style={[styles.actionLabel, { color: colors.danger }]}>
            Remover
          </Text>
        </Pressable>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...typography.body,
    fontWeight: '600',
  },
  hint: {
    ...typography.caption,
  },
  progressTrack: {
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceAlt,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: radius.pill,
  },
  details: {
    gap: spacing.xs,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  detailText: {
    ...typography.caption,
    color: colors.muted,
    flex: 1,
  },
  detailStrong: {
    ...typography.caption,
    fontWeight: '700',
  },
  note: {
    ...typography.caption,
    fontStyle: 'italic',
    lineHeight: 17,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
  },
  action: {
    flex: 1,
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceAlt,
  },
  actionLabel: {
    ...typography.caption,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.7,
  },
});
