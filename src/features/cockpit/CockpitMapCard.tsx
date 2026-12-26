import { Camera, LocationManager, Map, UserLocation } from '@maplibre/maplibre-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Linking,
  PermissionsAndroid,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { radius, spacing } from '../../theme';
import { CockpitCard } from './CockpitCard';
import { cockpitColors, cockpitShadows, cockpitTypography } from './palette';

/** Estilo escuro gratuito do OpenFreeMap (dados OpenStreetMap, sem API key). */
const MAP_STYLE = 'https://tiles.openfreemap.org/styles/dark';

/** Mapa vetorial real com seguimento de posição por GPS. */
export function CockpitMapCard() {
  const [permission, setPermission] = useState<boolean>(false);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let active = true;
    const check = async () => {
      if (Platform.OS !== 'android') {
        if (active) {
          setPermission(true);
          setChecked(true);
        }
        return;
      }
      try {
        const granted = await PermissionsAndroid.check(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        );
        if (active) {
          setPermission(granted);
          setChecked(true);
        }
      } catch {
        if (active) {
          setPermission(false);
          setChecked(true);
        }
      }
    };
    void check();
    return () => {
      active = false;
    };
  }, []);

  const requestGps = useCallback(async () => {
    const granted = await LocationManager.requestPermissions();
    setPermission(granted);
    setChecked(true);
  }, []);

  const openNavigationApp = useCallback(async () => {
    try {
      await Linking.openURL('geo:');
    } catch {
      try {
        await Linking.openURL('https://maps.google.com');
      } catch {
        // Nenhum app de navegação instalado.
      }
    }
  }, []);

  return (
    <CockpitCard title="NAVEGAÇÃO" contentStyle={styles.content}>
      <View style={styles.mapWrap}>
        {checked && permission ? (
          <>
            <Map
              mapStyle={MAP_STYLE}
              style={styles.map}
              compass={false}
              logo={false}
              attributionPosition={{ bottom: 3, right: 4 }}>
              <Camera
                initialViewState={{ zoom: 15, pitch: 22 }}
                trackUserLocation="course"
                zoom={15}
                pitch={22}
              />
              <UserLocation animated heading accuracy minDisplacement={5} />
            </Map>
            <View pointerEvents="none" style={styles.vignette} />
          </>
        ) : (
          <View style={styles.placeholder}>
            <Ionicons
              name="location-outline"
              size={28}
              color={cockpitColors.red}
            />
            <Text style={styles.placeholderText}>
              Ative o GPS para ver o mapa
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Ativar GPS"
              onPress={() => void requestGps()}
              style={({ pressed }) => [
                styles.gpsButton,
                pressed && styles.gpsButtonPressed,
              ]}>
              <Text style={styles.gpsButtonText}>ATIVAR GPS</Text>
            </Pressable>
          </View>
        )}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Abrir navegação"
          onPress={() => void openNavigationApp()}
          style={({ pressed }) => [
            styles.navButton,
            pressed && styles.gpsButtonPressed,
          ]}>
          <Ionicons name="navigate" size={14} color={cockpitColors.text} />
          <Text style={styles.navButtonText}>Abrir GPS</Text>
        </Pressable>

        <Text style={styles.attribution}>
          {checked && permission ? '© OpenStreetMap · OpenFreeMap' : ''}
        </Text>
      </View>
    </CockpitCard>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.xs,
  },
  mapWrap: {
    height: 168,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: '#0E1218',
    borderWidth: 1,
    borderColor: cockpitColors.border,
  },
  map: {
    flex: 1,
  },
  vignette: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 36,
    backgroundColor: 'rgba(8, 10, 14, 0.55)',
  },
  placeholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  placeholderText: {
    ...cockpitTypography.caption,
    color: cockpitColors.textSoft,
  },
  gpsButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: cockpitColors.redMuted,
    borderWidth: 1,
    borderColor: cockpitColors.red,
    marginTop: 2,
  },
  gpsButtonPressed: {
    opacity: 0.7,
  },
  gpsButtonText: {
    ...cockpitTypography.overline,
    fontSize: 9,
    color: cockpitColors.red,
  },
  navButton: {
    position: 'absolute',
    top: spacing.xs,
    right: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: cockpitColors.graphiteRaised,
    borderWidth: 1,
    borderColor: cockpitColors.red,
    ...cockpitShadows.redGlow,
  },
  navButtonText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: cockpitColors.text,
  },
  attribution: {
    position: 'absolute',
    bottom: 4,
    left: 6,
    fontSize: 8,
    color: cockpitColors.muted,
  },
});
