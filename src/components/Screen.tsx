import React, { type ReactNode } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { colors, spacing } from '../theme';

interface ScreenProps {
  children: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  edges?: readonly Edge[];
  contentStyle?: StyleProp<ViewStyle>;
}

/**
 * Wrapper de tela com SafeArea e, opcionalmente, scroll.
 * Usado por todas as telas para manter espaçamento e fundo consistentes.
 */
export function Screen({
  children,
  scroll = false,
  padded = true,
  edges = ['top'],
  contentStyle,
}: ScreenProps) {
  const content = [
    styles.content,
    padded && styles.padded,
    contentStyle,
  ] as StyleProp<ViewStyle>;

  return (
    <SafeAreaView style={styles.safe} edges={edges}>
      <View pointerEvents="none" style={styles.ambient} />
      {scroll ? (
        <ScrollView
          contentContainerStyle={content}
          contentInsetAdjustmentBehavior="never"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      ) : (
        <View style={content}>{children}</View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  /** Halo verde de instrumento no topo, atrás do conteúdo. */
  ambient: {
    position: 'absolute',
    top: -180,
    left: -80,
    right: -80,
    height: 260,
    borderRadius: 200,
    backgroundColor: colors.primary,
    opacity: 0.05,
  },
  content: {
    flexGrow: 1,
    gap: spacing.lg,
  },
  padded: {
    padding: spacing.lg,
  },
});
