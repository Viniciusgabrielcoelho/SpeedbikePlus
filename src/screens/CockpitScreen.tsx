import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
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
import { moduleBatteryPercent, useBleSession } from '../features/dashboard';
import { CockpitNative } from '../services/native/CockpitNative';
import { useSettingsStore } from '../store/useSettingsStore';
import { spacing } from '../theme';
import { cockpitColors } from '../features/cockpit/palette';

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
        ? moduleBatteryPercent(telemetry.battery)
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
});
