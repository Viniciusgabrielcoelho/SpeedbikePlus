import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { typography } from '../../theme';

interface AccountHeaderProps {
  title: string;
  subtitle?: string;
}

/** Cabeçalho padrão das telas de conta. */
export function AccountHeader({ title, subtitle }: AccountHeaderProps) {
  return (
    <View style={styles.wrapper}>
      <Text style={typography.title}>{title}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 2,
  },
  subtitle: {
    ...typography.caption,
    lineHeight: 18,
  },
});
