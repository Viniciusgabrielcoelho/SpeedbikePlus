import React from 'react';
import {
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { radius, spacing } from '../../theme';
import { cockpitColors, cockpitShadows, cockpitTypography } from './palette';
import type { CockpitMediaProps } from './types';

interface CockpitBottomBarProps extends CockpitMediaProps {
  stacked?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Faixa inferior: controle de mídia + atalhos Phone e Settings. */
export function CockpitBottomBar({
  mediaState,
  onMediaToggle,
  onMediaNext,
  onMediaPrev,
  onEnableMedia,
  stacked = false,
  style,
}: CockpitBottomBarProps) {
  const mediaEnabled = Boolean(mediaState?.available && onMediaToggle);
  const title = mediaState?.title || 'Nenhuma mídia ativa';
  const artist = mediaState?.artist || 'Acesso a notificações desligado';

  const openPhone = async () => {
    try {
      await Linking.openURL('tel:');
    } catch {
      // Nenhum discador disponível no dispositivo.
    }
  };

  const openSettings = async () => {
    try {
      await Linking.openSettings();
    } catch {
      // Não foi possível abrir as configurações do dispositivo.
    }
  };

  return (
    <View style={[styles.bar, stacked && styles.barStacked, style]}>
      <View style={[styles.mediaCard, stacked && styles.mediaCardStacked]}>
        <View pointerEvents="none" style={styles.mediaTopLight} />
        <View pointerEvents="none" style={styles.mediaAccent} />
        <View pointerEvents="none" style={styles.mediaWash} />

        <View style={styles.cover}>
          <View style={styles.coverGlow} />
          <View style={styles.coverEmber} />
          <Ionicons name="musical-notes" size={19} color={cockpitColors.text} />
        </View>

        <View style={styles.mediaText}>
          <Text style={styles.mediaTitle} numberOfLines={1}>
            {title}
          </Text>
          <Text style={styles.mediaArtist} numberOfLines={1}>
            {artist}
          </Text>
          {!mediaEnabled ? (
            <Pressable
              accessibilityRole="button"
              disabled={!onEnableMedia}
              onPress={onEnableMedia}
              style={styles.mediaHintWrap}>
              <Text style={styles.mediaHint} numberOfLines={1}>
                Ativar controle de mídia
              </Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.mediaControls}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Faixa anterior"
            disabled={!mediaEnabled || !onMediaPrev}
            onPress={onMediaPrev}
            style={({ pressed }) => [
              styles.mediaButton,
              (!mediaEnabled || !onMediaPrev) && styles.mediaButtonDisabled,
              pressed && mediaEnabled && styles.mediaButtonPressed,
            ]}>
            <Ionicons
              name="play-skip-back"
              size={15}
              color={cockpitColors.text}
            />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              mediaState?.playing ? 'Pausar mídia' : 'Reproduzir mídia'
            }
            disabled={!mediaEnabled}
            onPress={onMediaToggle}
            style={({ pressed }) => [
              styles.mediaButton,
              styles.mediaButtonPrimary,
              !mediaEnabled && styles.mediaButtonDisabled,
              pressed && mediaEnabled && styles.mediaButtonPressed,
            ]}>
            <Ionicons
              name={mediaState?.playing ? 'pause' : 'play'}
              size={16}
              color={cockpitColors.text}
            />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Próxima faixa"
            disabled={!mediaEnabled || !onMediaNext}
            onPress={onMediaNext}
            style={({ pressed }) => [
              styles.mediaButton,
              (!mediaEnabled || !onMediaNext) && styles.mediaButtonDisabled,
              pressed && mediaEnabled && styles.mediaButtonPressed,
            ]}>
            <Ionicons
              name="play-skip-forward"
              size={15}
              color={cockpitColors.text}
            />
          </Pressable>
        </View>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Abrir discador"
        onPress={() => void openPhone()}
        style={({ pressed }) => [
          styles.tile,
          stacked && styles.tileStacked,
          pressed && styles.tilePressed,
        ]}>
        <View pointerEvents="none" style={styles.tileLight} />
        <View style={[styles.tileIcon, styles.phoneIcon]}>
          <Ionicons name="call" size={20} color={cockpitColors.red} />
        </View>
        <View style={styles.tileText}>
          <Text style={styles.tileLabel}>PHONE</Text>
          <Text style={styles.phoneHint}>Discar</Text>
        </View>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Abrir configurações do dispositivo"
        onPress={() => void openSettings()}
        style={({ pressed }) => [
          styles.tile,
          stacked && styles.tileStacked,
          pressed && styles.tilePressed,
        ]}>
        <View pointerEvents="none" style={styles.tileLight} />
        <View style={[styles.tileIcon, styles.settingsIcon]}>
          <Ionicons
            name="settings-outline"
            size={20}
            color={cockpitColors.textSoft}
          />
        </View>
        <View style={styles.tileText}>
          <Text style={styles.tileLabel}>SETTINGS</Text>
          <Text style={styles.tileHint}>Sistema</Text>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  barStacked: {
    flexWrap: 'wrap',
  },
  mediaCard: {
    flex: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 72,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.lg,
    backgroundColor: cockpitColors.surface,
    borderWidth: 1,
    borderColor: cockpitColors.borderStrong,
    overflow: 'hidden',
    ...cockpitShadows.card,
  },
  mediaCardStacked: {
    flex: 0,
    width: '100%',
  },
  mediaTopLight: {
    position: 'absolute',
    top: 0,
    left: 24,
    right: 24,
    height: 1,
    backgroundColor: cockpitColors.highlight,
  },
  mediaAccent: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: 3,
    backgroundColor: cockpitColors.red,
  },
  mediaWash: {
    position: 'absolute',
    top: -30,
    right: -20,
    width: 120,
    height: 90,
    borderRadius: radius.pill,
    backgroundColor: cockpitColors.crimson,
    opacity: 0.16,
  },
  cover: {
    width: 46,
    height: 46,
    borderRadius: radius.sm,
    backgroundColor: '#241219',
    borderWidth: 1,
    borderColor: '#6E2838',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  coverGlow: {
    position: 'absolute',
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: cockpitColors.red,
    opacity: 0.32,
    top: 12,
    left: -6,
  },
  coverEmber: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderRadius: radius.pill,
    backgroundColor: cockpitColors.ember,
    opacity: 0.22,
    bottom: -6,
    right: -4,
  },
  mediaText: {
    flex: 1,
    gap: 2,
  },
  mediaTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: cockpitColors.text,
  },
  mediaArtist: {
    ...cockpitTypography.caption,
    fontSize: 11,
  },
  mediaHintWrap: {
    alignSelf: 'flex-start',
    marginTop: 2,
  },
  mediaHint: {
    ...cockpitTypography.caption,
    fontSize: 9,
    color: cockpitColors.amber,
  },
  mediaControls: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: 4,
  },
  mediaButton: {
    width: 30,
    height: 30,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: cockpitColors.graphiteRaised,
    borderWidth: 1,
    borderColor: cockpitColors.borderStrong,
  },
  mediaButtonPrimary: {
    backgroundColor: cockpitColors.crimson,
    borderColor: cockpitColors.red,
    ...cockpitShadows.redGlow,
  },
  mediaButtonDisabled: {
    opacity: 0.35,
  },
  mediaButtonPressed: {
    opacity: 0.8,
  },
  tile: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 72,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radius.lg,
    backgroundColor: cockpitColors.surface,
    borderWidth: 1,
    borderColor: cockpitColors.border,
    overflow: 'hidden',
    ...cockpitShadows.card,
  },
  tileStacked: {
    flex: 0,
    width: '47%',
  },
  tilePressed: {
    opacity: 0.75,
  },
  tileLight: {
    position: 'absolute',
    top: 0,
    left: 16,
    right: 16,
    height: 1,
    backgroundColor: cockpitColors.highlight,
  },
  tileIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  phoneIcon: {
    backgroundColor: cockpitColors.redMuted,
    borderColor: 'rgba(255, 59, 48, 0.3)',
  },
  settingsIcon: {
    backgroundColor: cockpitColors.graphiteRaised,
    borderColor: cockpitColors.borderStrong,
  },
  tileText: {
    flex: 1,
    gap: 2,
  },
  tileLabel: {
    ...cockpitTypography.overline,
    fontSize: 10,
    letterSpacing: 1.4,
    color: cockpitColors.text,
  },
  tileHint: {
    ...cockpitTypography.caption,
    fontSize: 10,
  },
  phoneHint: {
    fontSize: 10,
    fontWeight: '700',
    color: cockpitColors.red,
  },
});
