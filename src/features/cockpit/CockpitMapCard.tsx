import {
  Camera,
  GeoJSONSource,
  Layer,
  LocationManager,
  Map,
  UserLocation,
} from '@maplibre/maplibre-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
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

interface RouteInfo {
  geojson: string;
  distanceM: number;
  durationS: number;
  destination: string;
}

async function geocodeDestination(text: string): Promise<[number, number]> {
  const coords = text.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (coords) {
    return [Number(coords[1]), Number(coords[2])];
  }
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(text)}`;
  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!response.ok) {
    throw new Error('Não foi possível localizar o destino.');
  }
  const results = (await response.json()) as Array<{ lat: string; lon: string }>;
  if (!results.length) {
    throw new Error('Destino não encontrado.');
  }
  return [Number(results[0].lat), Number(results[0].lon)];
}

/** Mapa vetorial real com seguimento de posição por GPS e rota OSRM. */
export function CockpitMapCard() {
  const [permission, setPermission] = useState<boolean>(false);
  const [checked, setChecked] = useState(false);
  const [route, setRoute] = useState<RouteInfo | null>(null);
  const [routing, setRouting] = useState(false);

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

  const requestRoute = useCallback(() => {
    Alert.prompt(
      'Traçar rota',
      'Digite um endereço ou coordenadas "lat,lon":',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Traçar',
          onPress: async text => {
            const destination = text?.trim();
            if (!destination) {
              return;
            }
            setRouting(true);
            try {
              const position = await LocationManager.getCurrentPosition();
              if (!position) {
                throw new Error('GPS sem posição fixa. Aguarde o sinal.');
              }
              const [destLat, destLon] = await geocodeDestination(destination);
              const start = `${position.coords.longitude},${position.coords.latitude}`;
              const end = `${destLon},${destLat}`;
              const url = `https://router.project-osrm.org/route/v1/driving/${start};${end}?overview=full&geometries=geojson`;
              const response = await fetch(url, {
                headers: { Accept: 'application/json' },
              });
              if (!response.ok) {
                throw new Error('Serviço de rota indisponível.');
              }
              const data = (await response.json()) as {
                code: string;
                routes?: Array<{
                  distance: number;
                  duration: number;
                  geometry: { coordinates: number[][] };
                }>;
              };
              const best = data.routes?.[0];
              if (data.code !== 'Ok' || !best) {
                throw new Error('Nenhuma rota encontrada.');
              }
              setRoute({
                geojson: JSON.stringify({
                  type: 'Feature',
                  properties: {},
                  geometry: {
                    type: 'LineString',
                    coordinates: best.geometry.coordinates,
                  },
                }),
                distanceM: best.distance,
                durationS: best.duration,
                destination,
              });
            } catch (error) {
              Alert.alert(
                'Rota indisponível',
                error instanceof Error
                  ? error.message
                  : 'Não foi possível traçar a rota.',
              );
            } finally {
              setRouting(false);
            }
          },
        },
      ],
      'plain-text',
      '',
      'default',
    );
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
              {route ? (
                <>
                  <GeoJSONSource id="speedbike-route" data={route.geojson} />
                  <Layer
                    id="speedbike-route-line"
                    type="line"
                    source="speedbike-route"
                    paint={{
                      'line-color': cockpitColors.red,
                      'line-width': 4,
                      'line-opacity': 0.95,
                    }}
                  />
                </>
              ) : null}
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

        <View style={styles.mapActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Traçar rota"
            disabled={routing}
            onPress={requestRoute}
            style={({ pressed }) => [
              styles.actionButton,
              pressed && styles.gpsButtonPressed,
            ]}>
            <Ionicons name="navigate" size={13} color={cockpitColors.text} />
            <Text style={styles.navButtonText}>
              {routing ? '...' : 'Rota'}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Abrir navegação"
            onPress={() => void openNavigationApp()}
            style={({ pressed }) => [
              styles.actionButton,
              pressed && styles.gpsButtonPressed,
            ]}>
            <Ionicons name="open-outline" size={13} color={cockpitColors.text} />
            <Text style={styles.navButtonText}>GPS</Text>
          </Pressable>
        </View>

        {route ? (
          <View style={styles.routeInfo}>
            <Text style={styles.routeText} numberOfLines={1}>
              {(route.distanceM / 1000).toFixed(1)} km ·{' '}
              {Math.round(route.durationS / 60)} min
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Limpar rota"
              onPress={() => setRoute(null)}
              style={styles.clearButton}>
              <Ionicons name="close" size={12} color={cockpitColors.text} />
            </Pressable>
          </View>
        ) : null}

        <Text style={styles.attribution}>
          {checked && permission ? '© OpenStreetMap · OpenFreeMap · OSRM' : ''}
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
  mapActions: {
    position: 'absolute',
    top: spacing.xs,
    right: spacing.xs,
    flexDirection: 'row',
    gap: 6,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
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
  routeInfo: {
    position: 'absolute',
    left: spacing.xs,
    bottom: 22,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: cockpitColors.graphiteRaised,
    borderWidth: 1,
    borderColor: cockpitColors.red,
  },
  routeText: {
    fontSize: 10,
    fontWeight: '800',
    color: cockpitColors.text,
  },
  clearButton: {
    padding: 2,
  },
  attribution: {
    position: 'absolute',
    bottom: 4,
    left: 6,
    fontSize: 8,
    color: cockpitColors.muted,
  },
});
