import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Button, Card } from '../../components';
import { colors, radius, spacing, typography } from '../../theme';
import { MAINTENANCE_TIPS } from './maintenanceMeta';

interface TipCardProps {
  /** Dica contextual que entra na frente da lista quando faz sentido. */
  highlight?: string;
}

export function TipCard({ highlight }: TipCardProps) {
  const tips = highlight ? [highlight, ...MAINTENANCE_TIPS] : MAINTENANCE_TIPS;
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(
      () => setIndex(current => (current + 1) % tips.length),
      8000,
    );
    return () => clearInterval(timer);
  }, [tips.length]);

  const safeIndex = index % tips.length;

  return (
    <Card>
      <View style={styles.header}>
        <View style={styles.iconWrap}>
          <MaterialCommunityIcons
            name="lightbulb-on-outline"
            size={22}
            color={colors.warning}
          />
        </View>
        <Text style={styles.title}>Dica de manutenção</Text>
        <Text style={styles.counter}>
          {safeIndex + 1}/{tips.length}
        </Text>
      </View>
      <Text style={styles.tip}>{tips[safeIndex]}</Text>
      <Button
        label="Próxima dica"
        variant="ghost"
        onPress={() => setIndex(current => (current + 1) % tips.length)}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: colors.warningMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    ...typography.body,
    fontWeight: '600',
    flex: 1,
  },
  counter: {
    ...typography.caption,
    fontVariant: ['tabular-nums'],
  },
  tip: {
    ...typography.body,
    color: colors.muted,
    lineHeight: 22,
  },
});
