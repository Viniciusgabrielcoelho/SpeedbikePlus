import React, { type ReactNode } from 'react';
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { colors, elevation, radius, spacing, typography } from '../theme';

interface CardProps {
  children: ReactNode;
  title?: string;
  subtitle?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Superfície elevada do app: borda sutil, cantos arredondados e um filete
 * de destaque no topo quando tem título (marca visual do design system).
 */
export function Card({ children, title, subtitle, style }: CardProps) {
  return (
    <View style={[styles.card, style]}>
      <View pointerEvents="none" style={styles.topHighlight} />
      {title ? (
        <View style={styles.header}>
          <View style={styles.accent} />
          <View style={styles.headerText}>
            <Text style={styles.title}>{title}</Text>
            {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          </View>
        </View>
      ) : subtitle ? (
        <Text style={styles.subtitle}>{subtitle}</Text>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
    ...elevation.card,
  },
  topHighlight: {
    position: 'absolute',
    top: 0,
    left: spacing.lg,
    right: spacing.lg,
    height: 1,
    backgroundColor: colors.highlight,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  accent: {
    width: 3,
    height: 16,
    marginTop: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...typography.subtitle,
  },
  subtitle: {
    ...typography.caption,
  },
});
