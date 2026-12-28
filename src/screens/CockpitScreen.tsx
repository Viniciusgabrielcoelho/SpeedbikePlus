import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {
  CockpitBottomBar,
  CockpitMapCard,
  CockpitTopBar,
  RpmDial,
  VehicleStatusCard,
  formatClock,
  formatMapLabel,
} from '../features/cockpit';
import type { CockpitMediaState } from '../features/cockpit/types';
import { probeToLambda } from '../features/dashboard/afr';
import { useBleSession, voltageToPercent } from '../features/dashboard';
import { CockpitNative } from '../services/native/CockpitNative';
import { useAlertsStore } from '../store/useAlertsStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { cockpitColors } from '../features/cockpit/palette';
import { useTelemetryRecorder } from '../features/cockpit/useTelemetryRecorder';
import { spacing } from '../theme';

const EMPTY_MEDIA: CockpitMediaState = {
  title: 'Sem mídia ativa',
  artist: 'Controle indisponível',
  playing: false,
  available: false,
};

/** Cockpit vertical para uso no celular na moto, só com dados reais do módulo. */
export function CockpitScreen() {
  const { width } = useWindowDimensions();
  const { connected, connecting, telemetry } = useBleSession();
  const settings = useSettingsStore(state => state.settings);
  const activeAlert = useAlertsStore(state => state.active);
  const recorder = useTelemetryRecorder();

  const [time, setTime] = useState(() => formatClock());
  const [mediaState, setMediaState] = useState<CockpitMediaState>(EMPTY_MEDIA);
  const [mediaPermission, setMediaPermission] = useState(false);

  // Travamento em vertical só enquanto esta aba estiver em foco.
  useFocusEffect(
    useCallback(() => {
      void CockpitNative.lockPortrait();
      return () => {
        void CockpitNative.unlockOrientation();
      };
    }, []),
  );

  useEffect(() => {
    const timer = setInterval(() => setTime(formatClock()), 30_000);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        setTime(formatClock());
      }
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, []);

  const refreshMedia = useCallback(async () => {
    try {
      const granted = await CockpitNative.isNotificationAccessGranted();
      setMediaPermission(granted);
      if (!granted) {
        setMediaState(EMPTY_MEDIA);
        return;
      }
      setMediaState(await CockpitNative.getMediaState());
    } catch {
      setMediaState(EMPTY_MEDIA);
    }
  }, []);

  useEffect(() => {
    void refreshMedia();
    const timer = setInterval(() => void refreshMedia(), 1500);
    return () => clearInterval(timer);
  }, [refreshMedia]);

  const handleMediaAction = useCallback(
    async (action: 'toggle' | 'next' | 'prev') => {
      try {
        if (action === 'toggle') {
          await CockpitNative.togglePlay();
        } else if (action === 'next') {
          await CockpitNative.skipNext();
        } else {
          await CockpitNative.skipPrevious();
        }
        await refreshMedia();
      } catch {
        setMediaState(EMPTY_MEDIA);
      }
    },
    [refreshMedia],
  );

  const batteryPercent = useMemo(
    () =>
      connected && telemetry.battery > 0
        ? voltageToPercent(telemetry.battery)
        : null,
    [connected, telemetry.battery],
  );

  const lambdaValue = useMemo(
    () =>
      connected && telemetry.probe !== undefined
        ? probeToLambda(telemetry.probe)
        : undefined,
    [connected, telemetry.probe],
  );

  const dialSize = Math.round(Math.max(200, Math.min(252, width - 88)));

  const mediaProps = {
    mediaState,
    onEnableMedia: mediaPermission
      ? undefined
      : () => void CockpitNative.openNotificationAccessSettings(),
    onMediaToggle: mediaState.available
      ? () => void handleMediaAction('toggle')
      : undefined,
    onMediaNext: mediaState.available
      ? () => void handleMediaAction('next')
      : undefined,
    onMediaPrev: mediaState.available
      ? () => void handleMediaAction('prev')
      : undefined,
  };

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom', 'left', 'right']}>
      <View style={styles.container}>
        <View pointerEvents="none" style={styles.background}>
          <View style={styles.bgUpper} />
          <View style={styles.bgLower} />
          <View style={styles.bgRedHalo} />
          <View style={styles.bgOrangeHalo} />
          <View style={styles.bgHairline} />
          <View style={styles.bgSideFilete} />
        </View>

        {activeAlert ? (
          <View
            style={[
              styles.alertBanner,
              {
                borderColor:
                  activeAlert.severity === 'danger'
                    ? cockpitColors.red
                    : cockpitColors.amber,
              },
            ]}>
            <Ionicons
              name="alert-triangle"
              size={15}
              color={
                activeAlert.severity === 'danger'
                  ? cockpitColors.red
                  : cockpitColors.amber
              }
            />
            <Text style={styles.alertText}>{activeAlert.message}</Text>
          </View>
        ) : null}

        <CockpitTopBar
          time={time}
          connected={connected}
          connecting={connecting}
          batteryPercent={batteryPercent}
        />

        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}>
          <CockpitMapCard />
          <RpmDial
            size={dialSize}
            connected={connected}
            rpm={telemetry.rpm}
            maxRpm={settings.rpmMax}
            shiftRpm={settings.gearShiftRpm}
            tps={telemetry.tps}
            lambdaValue={lambdaValue}
            injection={telemetry.injection}
            mapLabel={formatMapLabel(telemetry.mapIndex)}
          />
          <VehicleStatusCard
            connected={connected}
            voltage={telemetry.battery}
            temperature={telemetry.temperature}
          />
          <CockpitBottomBar {...mediaProps} stacked />
          <Pressable
            accessibilityRole="button"
            disabled={!recorder.recording && !connected}
            onPress={
              recorder.recording
                ? () => void recorder.stopAndShare()
                : recorder.start
            }
            style={({ pressed }) => [
              styles.recordButton,
              recorder.recording && styles.recordButtonActive,
              !recorder.recording && !connected && styles.recordButtonDisabled,
              pressed && styles.recordButtonPressed,
            ]}>
            <Ionicons
              name={recorder.recording ? 'stop-circle' : 'recording-outline'}
              size={15}
              color={
                recorder.recording ? cockpitColors.red : cockpitColors.textSoft
              }
            />
            <Text style={styles.recordText}>
              {recorder.recording
                ? `Parar e compartilhar (${recorder.count})`
                : 'Gravar telemetria'}
            </Text>
          </Pressable>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: cockpitColors.backdrop,
  },
  container: {
    flex: 1,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.sm + 2,
    gap: spacing.sm + 2,
  },
  background: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    overflow: 'hidden',
  },
  bgUpper: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '45%',
    backgroundColor: cockpitColors.graphite,
    opacity: 0.95,
  },
  bgLower: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '40%',
    backgroundColor: cockpitColors.graphiteRaised,
    opacity: 0.65,
  },
  bgRedHalo: {
    position: 'absolute',
    top: -110,
    left: -70,
    width: 280,
    height: 280,
    borderRadius: 999,
    backgroundColor: cockpitColors.red,
    opacity: 0.09,
  },
  bgOrangeHalo: {
    position: 'absolute',
    top: -60,
    right: -90,
    width: 230,
    height: 230,
    borderRadius: 999,
    backgroundColor: cockpitColors.ember,
    opacity: 0.05,
  },
  bgHairline: {
    position: 'absolute',
    top: '45%',
    left: spacing.sm,
    right: spacing.sm,
    height: 1,
    backgroundColor: cockpitColors.red,
    opacity: 0.16,
  },
  bgSideFilete: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: 2,
    backgroundColor: cockpitColors.crimson,
    opacity: 0.65,
  },
  content: {
    gap: spacing.sm + 2,
    paddingBottom: spacing.lg,
  },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 12,
    backgroundColor: cockpitColors.surface,
    borderWidth: 1,
  },
  alertText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '800',
    color: cockpitColors.text,
  },
  recordButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: 40,
    paddingHorizontal: spacing.md,
    borderRadius: 12,
    backgroundColor: cockpitColors.surface,
    borderWidth: 1,
    borderColor: cockpitColors.borderStrong,
  },
  recordButtonActive: {
    borderColor: cockpitColors.red,
    backgroundColor: cockpitColors.redMuted,
  },
  recordButtonDisabled: {
    opacity: 0.45,
  },
  recordButtonPressed: {
    opacity: 0.75,
  },
  recordText: {
    fontSize: 11,
    fontWeight: '700',
    color: cockpitColors.textSoft,
  },
});
