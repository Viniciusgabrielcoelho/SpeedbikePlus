import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { radius, spacing } from '../../theme';
import { cockpitColors, cockpitShadows, cockpitTypography } from './palette';

interface RouteDestinationModalProps {
  visible: boolean;
  loading?: boolean;
  error?: string | null;
  onCancel: () => void;
  onSubmit: (destination: string) => void;
}

/** Converte "lat,lon" em par numérico válido, ou retorna null. */
export function parseDestinationCoordinates(
  text: string,
): [number, number] | null {
  const match = text.match(
    /^([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)$/,
  );
  if (!match) {
    return null;
  }
  const lat = Number(match[1]);
  const lon = Number(match[2]);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180
  ) {
    return null;
  }
  return [lat, lon];
}

/** Valida destino antes de chamar geocodificação ou roteamento. */
export function validateDestination(text: string): string | null {
  const value = text.trim();
  if (!value) {
    return 'Digite um endereço ou coordenadas "lat,lon".';
  }
  const match = value.match(
    /^([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)$/,
  );
  if (match) {
    const lat = Number(match[1]);
    const lon = Number(match[2]);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      return 'Latitude inválida. Use um valor entre -90 e 90.';
    }
    if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
      return 'Longitude inválida. Use um valor entre -180 e 180.';
    }
  }
  return null;
}

/** Modal próprio (Android + iOS) para pedir o destino da rota. */
export function RouteDestinationModal({
  visible,
  loading = false,
  error,
  onCancel,
  onSubmit,
}: RouteDestinationModalProps) {
  const [destination, setDestination] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setDestination('');
      setLocalError(null);
    }
  }, [visible]);

  const submit = () => {
    const validationError = validateDestination(destination);
    if (validationError) {
      setLocalError(validationError);
      return;
    }
    setLocalError(null);
    onSubmit(destination.trim());
  };

  const message = localError ?? error ?? null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fechar modal"
          style={StyleSheet.absoluteFill}
          onPress={onCancel}
        />
        <View style={styles.dialog}>
          <View pointerEvents="none" style={styles.topAccent} />
          <Text style={styles.title}>TRAÇAR ROTA</Text>
          <Text style={styles.hint}>
            Digite um endereço ou coordenadas "lat,lon".
          </Text>
          <TextInput
            accessibilityLabel="Destino da rota"
            style={[styles.input, message && styles.inputError]}
            value={destination}
            onChangeText={value => {
              setDestination(value);
              setLocalError(null);
            }}
            placeholder="Ex.: Av. Paulista, 1000 ou -23.55,-46.63"
            placeholderTextColor={cockpitColors.dim}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="go"
            editable={!loading}
            onSubmitEditing={submit}
          />
          {message ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {message}
            </Text>
          ) : null}
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancelar"
              onPress={onCancel}
              style={({ pressed }) => [
                styles.cancelButton,
                pressed && styles.pressed,
              ]}>
              <Text style={styles.cancelText}>Cancelar</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Traçar rota"
              disabled={loading}
              onPress={submit}
              style={({ pressed }) => [
                styles.submitButton,
                pressed && styles.pressed,
              ]}>
              {loading ? (
                <ActivityIndicator size="small" color={cockpitColors.text} />
              ) : null}
              <Text style={styles.submitText}>Traçar rota</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.xl,
    backgroundColor: 'rgba(5, 7, 10, 0.82)',
  },
  dialog: {
    backgroundColor: cockpitColors.graphite,
    borderWidth: 1,
    borderColor: cockpitColors.borderStrong,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
    overflow: 'hidden',
    ...cockpitShadows.card,
  },
  topAccent: {
    position: 'absolute',
    top: 0,
    left: 24,
    width: 52,
    height: 2,
    backgroundColor: cockpitColors.red,
  },
  title: {
    ...cockpitTypography.overline,
    color: cockpitColors.red,
  },
  hint: {
    ...cockpitTypography.caption,
    color: cockpitColors.textSoft,
    lineHeight: 17,
  },
  input: {
    backgroundColor: cockpitColors.graphiteDeep,
    borderWidth: 1,
    borderColor: cockpitColors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    color: cockpitColors.text,
    fontSize: 14,
  },
  inputError: {
    borderColor: cockpitColors.red,
  },
  error: {
    ...cockpitTypography.caption,
    color: cockpitColors.red,
    lineHeight: 16,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  cancelButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: cockpitColors.borderStrong,
  },
  cancelText: {
    fontSize: 12,
    fontWeight: '700',
    color: cockpitColors.textSoft,
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.pill,
    backgroundColor: cockpitColors.redMuted,
    borderWidth: 1,
    borderColor: cockpitColors.red,
    ...cockpitShadows.redGlow,
  },
  submitText: {
    fontSize: 12,
    fontWeight: '800',
    color: cockpitColors.text,
  },
  pressed: {
    opacity: 0.7,
  },
});
