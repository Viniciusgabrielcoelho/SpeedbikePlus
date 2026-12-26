import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../../theme';

interface HoldToConfirmProps {
  label: string;
  holdingLabel?: string;
  durationMs?: number;
  disabled?: boolean;
  onConfirm: () => void;
}

/**
 * Botão de confirmação por toque longo (evita ações destrutivas por acidente).
 * Soltar antes do tempo cancela e zera o progresso.
 */
export function HoldToConfirm({
  label,
  holdingLabel = 'Continue segurando...',
  durationMs = 3000,
  disabled = false,
  onConfirm,
}: HoldToConfirmProps) {
  const [progress, setProgress] = useState(0);
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const startedAt = useRef(0);

  const stop = () => {
    if (timer.current) {
      clearInterval(timer.current);
      timer.current = null;
    }
    setHolding(false);
    setProgress(0);
  };

  useEffect(
    () => () => {
      if (timer.current) {
        clearInterval(timer.current);
      }
    },
    [],
  );

  const start = () => {
    if (disabled || timer.current) {
      return;
    }
    startedAt.current = Date.now();
    setHolding(true);
    timer.current = setInterval(() => {
      const next = Math.min(1, (Date.now() - startedAt.current) / durationMs);
      setProgress(next);
      if (next >= 1) {
        stop();
        onConfirm();
      }
    }, 50);
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={`Mantenha pressionado por ${Math.round(
        durationMs / 1000,
      )} segundos`}
      disabled={disabled}
      onPressIn={start}
      onPressOut={stop}
      style={[styles.button, disabled && styles.disabled]}>
      <View
        pointerEvents="none"
        style={[styles.fill, { width: `${progress * 100}%` as `${number}%` }]}
      />
      <Text style={styles.label}>{holding ? holdingLabel : label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.danger,
    backgroundColor: colors.dangerMuted,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    paddingHorizontal: spacing.lg,
  },
  fill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: colors.danger,
    opacity: 0.35,
  },
  label: {
    ...typography.body,
    fontWeight: '600',
    color: colors.text,
    textAlign: 'center',
  },
  disabled: {
    opacity: 0.45,
  },
});
