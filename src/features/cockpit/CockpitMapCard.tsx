import {
  Camera,
  GeoJSONSource,
  Layer,
  LocationManager,
  Map,
  UserLocation,
} from '@maplibre/maplibre-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import { parseDestinationCoordinates, RouteDestinationModal } from './RouteDestinationModal';

/** Estilo escuro gratuito do OpenFreeMap (dados OpenStreetMap, sem API key). */
const MAP_STYLE = 'https://tiles.openfreemap.org/styles/dark';
const FETCH_TIMEOUT_MS = 10000;

interface RouteInfo {
  geojson: string;
  distanceM: number;
  durationS: number;
  destination: string;
}

type FetchFailureKind = 'aborted' | 'timeout' | 'network' | 'service';

class RouteFetchError extends Error {
  readonly kind: FetchFailureKind;

  constructor(kind: FetchFailureKind, message: string) {
    super(message);
    this.kind = kind;
  }
}

/** Fetch com timeout e abort encadeado; cancelamento externo não vira erro de UI. */
async function fetchJson<T>(
  url: string,
  signal: AbortSignal,
  service: string,
): Promise<T> {
  if (signal.aborted) {
    throw new RouteFetchError('aborted', 'Requisição cancelada.');
  }
  const controller = new AbortController();
  let timedOut = false;
  const onExternalAbort = () => controller.abort();
  signal.addEventListener('abort', onExternalAbort, { once: true });
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, FETCH_TIMEOUT_MS);

  const failure = (err: unknown): RouteFetchError => {
    if (signal.aborted && !timedOut) {
      return new RouteFetchError('aborted', 'Requisição cancelada.');
    }
    if (timedOut) {
      return new RouteFetchError(
        'timeout',
        `Tempo esgotado ao consultar ${service}. Verifique a conexão e tente novamente.`,
      );
    }
    return err instanceof RouteFetchError
      ? err
      : new RouteFetchError(
          'network',
          `Sem conexão com a internet ao consultar ${service}.`,
        );
  };

  try {
    let response: Response;
    try {
      response = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
    } catch (err) {
      throw failure(err);
    }
    if (!response.ok) {
      throw new RouteFetchError(
        'service',
        `Serviço de ${service} indisponível (HTTP ${response.status}). Tente novamente.`,
      );
    }
    try {
      return (await response.json()) as T;
    } catch (err) {
      throw failure(err);
    }
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', onExternalAbort);
  }
}

async function geocodeDestination(
  text: string,
  signal: AbortSignal,
): Promise<[number, number]> {
  const coords = parseDestinationCoordinates(text);
  if (coords) {
    return coords;
  }
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(text)}`;
  const results = await fetchJson<
    Array<{ lat: string; lon: string }>
  >(url, signal, 'endereços');
  const first = Array.isArray(results) ? results[0] : undefined;
  const lat = Number(first?.lat);
  const lon = Number(first?.lon);
  if (
    !first ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180
  ) {
    throw new Error('Destino não encontrado.');
  }
  return [lat, lon];
}

/** Mapa vetorial real com seguimento de posição por GPS e rota OSRM. */
export function CockpitMapCard() {
  const [permission, setPermission] = useState<boolean>(false);
  const [checked, setChecked] = useState(false);
  const [route, setRoute] = useState<RouteInfo | null>(null);
  const [routing, setRouting] = useState(false);
  const [destinationVisible, setDestinationVisible] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const cancelPendingRoute = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  useEffect(() => cancelPendingRoute, [cancelPendingRoute]);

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

  const openRouteModal = useCallback(() => {
    setRouteError(null);
    setDestinationVisible(true);
  }, []);

  const closeRouteModal = useCallback(() => {
    cancelPendingRoute();
    setRouting(false);
    setRouteError(null);
    setDestinationVisible(false);
  }, [cancelPendingRoute]);

  const clearRoute = useCallback(() => {
    cancelPendingRoute();
    setRouting(false);
    setRouteError(null);
    setRoute(null);
  }, [cancelPendingRoute]);

  const submitRoute = useCallback(
    async (destination: string) => {
      cancelPendingRoute();
      const controller = new AbortController();
      abortRef.current = controller;
      setRouting(true);
      setRouteError(null);
      try {
        const position = await LocationManager.getCurrentPosition();
        if (!position) {
          throw new Error('GPS sem posição fixa. Aguarde o sinal.');
        }
        const [destLat, destLon] = await geocodeDestination(
          destination,
          controller.signal,
        );
        const start = `${position.coords.longitude},${position.coords.latitude}`;
        const end = `${destLon},${destLat}`;
        const url = `https://router.project-osrm.org/route/v1/driving/${start};${end}?overview=full&geometries=geojson`;
        const data = await fetchJson<{
          code: string;
          routes?: Array<{
            distance: number;
            duration: number;
            geometry: { coordinates: number[][] };
          }>;
        }>(url, controller.signal, 'rotas');
        const best = data?.routes?.[0];
        if (
          data?.code !== 'Ok' ||
          !best ||
          !Array.isArray(best.geometry?.coordinates) ||
          !best.geometry.coordinates.length
        ) {
          throw new Error('Nenhuma rota encontrada.');
        }
        if (!controller.signal.aborted) {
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
          setDestinationVisible(false);
        }
      } catch (error) {
        if (
          !controller.signal.aborted &&
          !(error instanceof RouteFetchError && error.kind === 'aborted')
        ) {
          setRouteError(
            error instanceof Error
              ? error.message
              : 'Não foi possível traçar a rota.',
          );
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          setRouting(false);
        }
      }
    },
    [cancelPendingRoute],
  );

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
            onPress={openRouteModal}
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
              onPress={clearRoute}
              style={styles.clearButton}>
              <Ionicons name="close" size={12} color={cockpitColors.text} />
            </Pressable>
          </View>
        ) : null}

        <Text style={styles.attribution}>
          {checked && permission ? '© OpenStreetMap · OpenFreeMap · OSRM' : ''}
        </Text>
      </View>
      <RouteDestinationModal
        visible={destinationVisible}
        loading={routing}
        error={routeError}
        onCancel={closeRouteModal}
        onSubmit={destination => void submitRoute(destination)}
      />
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
