import { StyleSheet } from 'react-native';
import { colors, spacing, typography } from '../theme';

/** Estilos compartilhados pelas telas placeholder. */
export const screenStyles = StyleSheet.create({
  title: {
    ...typography.title,
  },
  subtitle: {
    ...typography.caption,
  },
  section: {
    gap: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  error: {
    ...typography.caption,
    color: colors.danger,
  },
  note: {
    ...typography.caption,
    lineHeight: 18,
  },
  value: {
    ...typography.body,
    color: colors.primary,
    fontVariant: ['tabular-nums'],
  },
  muted: {
    ...typography.body,
    color: colors.muted,
  },
});
