import React, { useEffect, useRef, useState, useCallback } from 'react';
import { View, StyleSheet, Text, ActivityIndicator } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_DEFAULT } from 'react-native-maps';
import { MaterialIcons } from '@expo/vector-icons';
import { Colors, Radius, Shadow, Fonts } from '../constants/theme';

export interface TrackingMapProps {
  restaurantLat:  number | null;
  restaurantLng:  number | null;
  restaurantName: string;
  clientLat:      number | null;
  clientLng:      number | null;
  driverLat:      number | null;
  driverLng:      number | null;
  driverName:     string | null;
  phase: 'none' | 'waiting' | 'pickup' | 'driving';
  mini?: boolean;
}

interface LatLng { latitude: number; longitude: number; }

// Goiânia centro como fallback
const GOIANIA_CENTER: LatLng = { latitude: -16.6799, longitude: -49.255 };

async function fetchRoute(from: LatLng, to: LatLng): Promise<LatLng[]> {
  try {
    const url =
      `https://router.project-osrm.org/route/v1/driving/` +
      `${from.longitude},${from.latitude};${to.longitude},${to.latitude}` +
      `?overview=simplified&geometries=geojson`;
    const res  = await fetch(url, { headers: { 'User-Agent': 'UPCliente/1.0' } });
    const data = await res.json();
    const coords: [number, number][] = data?.routes?.[0]?.geometry?.coordinates ?? [];
    if (coords.length === 0) return [from, to];
    return coords.map(([lng, lat]) => ({ latitude: lat, longitude: lng }));
  } catch {
    return [from, to];
  }
}

function fitRegion(points: LatLng[]) {
  const valid = points.filter(Boolean);
  if (valid.length === 0) {
    return { ...GOIANIA_CENTER, latitudeDelta: 0.08, longitudeDelta: 0.08 };
  }
  if (valid.length === 1) {
    return { latitude: valid[0].latitude, longitude: valid[0].longitude, latitudeDelta: 0.02, longitudeDelta: 0.02 };
  }
  const lats = valid.map((p) => p.latitude);
  const lngs = valid.map((p) => p.longitude);
  const minLat = Math.min(...lats), maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
  return {
    latitude:      (minLat + maxLat) / 2,
    longitude:     (minLng + maxLng) / 2,
    latitudeDelta:  Math.max((maxLat - minLat) * 1.7, 0.015),
    longitudeDelta: Math.max((maxLng - minLng) * 1.7, 0.015),
  };
}

function PinIcon({ icon, color }: { icon: string; color: string }) {
  return (
    <View style={[ps.pin, { backgroundColor: color }]}>
      <MaterialIcons name={icon as any} size={18} color="#fff" />
    </View>
  );
}

const PHASE_LABELS: Record<string, string> = {
  waiting: 'Localização do restaurante e endereço de entrega',
  pickup:  'Entregador indo coletar no restaurante',
  driving: 'Entregador a caminho — ao vivo',
};

export default function TrackingMap({
  restaurantLat, restaurantLng, restaurantName,
  clientLat, clientLng,
  driverLat, driverLng, driverName,
  phase,
  mini = false,
}: TrackingMapProps) {
  const mapRef = useRef<MapView>(null);
  const [route,        setRoute]        = useState<LatLng[]>([]);
  const [routeLoading, setRouteLoading] = useState(false);

  const restaurant = restaurantLat != null && restaurantLng != null
    ? { latitude: restaurantLat, longitude: restaurantLng } : null;
  const client  = clientLat != null && clientLng != null
    ? { latitude: clientLat, longitude: clientLng } : null;
  const driver  = driverLat != null && driverLng != null
    ? { latitude: driverLat, longitude: driverLng } : null;

  const showRestaurant = !!restaurant && (phase === 'waiting' || phase === 'pickup' || phase === 'driving');
  const showClient     = !!client     && (phase === 'waiting' || phase === 'driving');
  const showDriver     = !!driver     && (phase === 'pickup'  || phase === 'driving');

  const hasAnyCoord = showRestaurant || showClient || showDriver;

  const loadRoute = useCallback(async () => {
    if (phase === 'pickup' && driver && restaurant) {
      setRouteLoading(true);
      const r = await fetchRoute(driver, restaurant);
      setRoute(r);
      setRouteLoading(false);
    } else if (phase === 'driving' && driver && client) {
      setRouteLoading(true);
      const r = await fetchRoute(driver, client);
      setRoute(r);
      setRouteLoading(false);
    } else {
      setRoute([]);
    }
  }, [phase, driverLat, driverLng, restaurantLat, restaurantLng, clientLat, clientLng]);

  useEffect(() => { loadRoute(); }, [loadRoute]);

  useEffect(() => {
    const visible: LatLng[] = [];
    if (showRestaurant && restaurant) visible.push(restaurant);
    if (showClient     && client)     visible.push(client);
    if (showDriver     && driver)     visible.push(driver);
    if (visible.length > 0) {
      mapRef.current?.animateToRegion(fitRegion(visible), 700);
    }
  }, [driverLat, driverLng, clientLat, clientLng, restaurantLat, restaurantLng, phase]);

  if (phase === 'none') return null;

  const visiblePoints: LatLng[] = ([
    showRestaurant ? restaurant : null,
    showClient     ? client     : null,
    showDriver     ? driver     : null,
  ] as (LatLng | null)[]).filter((p): p is LatLng => p !== null);

  const routeColor = phase === 'driving' ? '#7C3AED' : Colors.primary;
  const iconColor  = phase === 'driving' ? '#7C3AED' : Colors.primary;
  const mapHeight  = mini ? 170 : 240;

  return (
    <View style={[s.wrap, mini && s.wrapMini]}>
      <View style={[s.header, mini && s.headerMini]}>
        <MaterialIcons
          name={phase === 'driving' ? 'delivery-dining' : phase === 'pickup' ? 'two-wheeler' : 'map'}
          size={mini ? 14 : 16}
          color={iconColor}
        />
        <Text style={[s.headerText, phase === 'driving' && { color: '#7C3AED' }, mini && { fontSize: 11 }]}>
          {PHASE_LABELS[phase]}
        </Text>
        {(routeLoading || !hasAnyCoord) && (
          <ActivityIndicator size="small" color={Colors.primary} style={{ marginLeft: 4 }} />
        )}
      </View>

      <MapView
        ref={mapRef}
        style={[s.map, { height: mapHeight }]}
        provider={PROVIDER_DEFAULT}
        initialRegion={fitRegion(visiblePoints)}
        showsUserLocation={false}
        showsMyLocationButton={false}
        showsCompass={false}
        toolbarEnabled={false}
        scrollEnabled={!mini}
        zoomEnabled={!mini}
        pitchEnabled={false}
        rotateEnabled={false}
      >
        {showRestaurant && restaurant && (
          <Marker
            coordinate={restaurant}
            title={restaurantName || 'Restaurante'}
            description={phase === 'pickup' ? 'Destino do entregador' : 'Restaurante'}
          >
            <PinIcon icon="storefront" color={Colors.primary} />
          </Marker>
        )}

        {showClient && client && (
          <Marker
            coordinate={client}
            title="Seu endereço"
            description={phase === 'driving' ? 'Destino do entregador' : 'Endereço de entrega'}
          >
            <PinIcon icon="home" color="#16A34A" />
          </Marker>
        )}

        {showDriver && driver && (
          <Marker
            coordinate={driver}
            title={driverName || 'Entregador'}
            description={phase === 'pickup' ? 'Indo buscar no restaurante' : 'Indo entregar seu pedido'}
          >
            <PinIcon icon="delivery-dining" color="#7C3AED" />
          </Marker>
        )}

        {route.length > 1 && (
          <Polyline
            coordinates={route}
            strokeColor={routeColor}
            strokeWidth={4}
            lineDashPattern={[0]}
          />
        )}
      </MapView>

      {!hasAnyCoord && (
        <View style={[s.locatingBanner, mini && { padding: 6 }]}>
          <MaterialIcons name="location-searching" size={13} color={Colors.textSecondary} />
          <Text style={[s.locatingText, mini && { fontSize: 11 }]}>Localizando endereço no mapa…</Text>
        </View>
      )}

      {hasAnyCoord && (
        <View style={[s.legend, mini && s.legendMini]}>
          {showRestaurant && (
            <View style={s.legendItem}>
              <View style={[s.dot, { backgroundColor: Colors.primary }]} />
              <Text style={[s.legendText, mini && { fontSize: 11 }]}>
                {mini
                  ? (restaurantName || 'Restaurante')
                  : phase === 'pickup' ? `${restaurantName} (destino)` : restaurantName || 'Restaurante'}
              </Text>
            </View>
          )}
          {showClient && (
            <View style={s.legendItem}>
              <View style={[s.dot, { backgroundColor: '#16A34A' }]} />
              <Text style={[s.legendText, mini && { fontSize: 11 }]}>
                {mini ? 'Seu endereço' : phase === 'driving' ? 'Seu endereço (destino)' : 'Seu endereço'}
              </Text>
            </View>
          )}
          {showDriver && (
            <View style={s.legendItem}>
              <View style={[s.dot, { backgroundColor: '#7C3AED' }]} />
              <View style={s.liveRow}>
                <View style={s.liveDot} />
                <Text style={[s.legendText, mini && { fontSize: 11 }]}>{driverName || 'Entregador'}</Text>
              </View>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const ps = StyleSheet.create({
  pin: {
    width: 34, height: 34, borderRadius: 17,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: '#fff',
    elevation: 4,
    shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 3, shadowOffset: { width: 0, height: 1 },
  },
});

const s = StyleSheet.create({
  wrap:          { marginHorizontal: 16, marginBottom: 12, borderRadius: Radius.lg, overflow: 'hidden', backgroundColor: '#fff', ...Shadow.sm },
  wrapMini:      { marginBottom: 8 },
  header:        { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 10, paddingBottom: 8 },
  headerMini:    { padding: 8, paddingBottom: 6 },
  headerText:    { flex: 1, fontSize: 12, fontFamily: Fonts.semiBold, color: Colors.primary },
  map:           { width: '100%', height: 240 },
  locatingBanner:{ flexDirection: 'row', alignItems: 'center', gap: 6, padding: 10, backgroundColor: '#F9FAFB', borderTopWidth: 1, borderTopColor: '#f0f0f0' },
  locatingText:  { fontSize: 12, fontFamily: Fonts.regular, color: Colors.textSecondary },
  legend:        { flexDirection: 'row', gap: 12, padding: 10, flexWrap: 'wrap', borderTopWidth: 1, borderTopColor: '#f0f0f0' },
  legendMini:    { padding: 7, gap: 10 },
  legendItem:    { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot:           { width: 9, height: 9, borderRadius: 5 },
  legendText:    { fontSize: 12, fontFamily: Fonts.regular, color: '#666' },
  liveRow:       { flexDirection: 'row', alignItems: 'center', gap: 4 },
  liveDot:       { width: 6, height: 6, borderRadius: 3, backgroundColor: '#EF4444' },
});
