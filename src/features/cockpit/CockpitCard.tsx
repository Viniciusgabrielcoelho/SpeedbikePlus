import React, { type ReactNode } from 'react';
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { radius, spacing } from '../../theme';
import { cockpitColors, cockpitShadows, cockpitTypography } from './palette';

interface CockpitCardProps {
  title?: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}

/** Superfície elevada do cockpit: borda iluminada e filete vermelho no topo. */
export function CockpitCard({
  title,
  children,
  style,
  contentStyle,
}: CockpitCardProps) {
  return (
    <View style={[styles.card, style]}>
      <View pointerEvents="none" style={styles.topLight} />
      <View pointerEvents="none" style={styles.topAccent} />
      {title ? (
        <View style={styles.header}>
          <View style={styles.headerMark} />
          <Text style={styles.title}>{title}</Text>
          <View style={styles.headerRule} />
        </View>
      ) : null}
      <View style={[styles.content, contentStyle]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: cockpitColors.surface,
    borderWidth: 1,
    borderColor: cockpitColors.border,
    borderRadius: radius.lg,
    padding: spacing.md + 2,
    gap: spacing.sm + 2,
    overflow: 'hidden',
    ...cockpitShadows.card,
  },
  topLight: {
    position: 'absolute',
    top: 0,
    left: 24,
    right: 24,
    height: 1,
    backgroundColor: cockpitColors.highlight,
  },
  topAccent: {
    position: 'absolute',
    top: 0,
    left: 24,
    width: 52,
    height: 2,
    backgroundColor: cockpitColors.red,
    opacity: 0.85,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  headerMark: {
    width: 3,
    height: 12,
    borderRadius: 2,
    backgroundColor: cockpitColors.red,
  },
  title: {
    ...cockpitTypography.overline,
    fontSize: 10,
    color: cockpitColors.textSoft,
  },
  headerRule: {
    flex: 1,
    height: 1,
    backgroundColor: cockpitColors.border,
    opacity: 0.8,
  },
  content: {
    flex: 1,
    gap: spacing.sm,
  },
});
