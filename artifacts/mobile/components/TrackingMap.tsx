import React from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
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

const PHASE_LABELS: Record<string, string> = {
  waiting: 'Localização do restaurante e endereço de entrega',
  pickup:  'Entregador indo coletar no restaurante',
  driving: 'Entregador a caminho — localização em tempo real',
};

// Mapa embutido via OpenStreetMap iframe (funciona no web sem abrir app externo)
function EmbedMap({ lat, lng, height }: { lat: number; lng: number; height: number }) {
  const delta = 0.012;
  const bbox  = `${lng - delta},${lat - delta},${lng + delta},${lat + delta}`;
  const src   = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat},${lng}`;

  return React.createElement('iframe', {
    src,
    style: { width: '100%', height: `${height}px`, border: 'none', display: 'block' },
    loading: 'lazy',
    sandbox: 'allow-scripts allow-same-origin',
  } as any);
}

// Web fallback — embedded OpenStreetMap (no external app)
export default function TrackingMap({
  restaurantLat, restaurantLng,
  clientLat, clientLng,
  driverLat, driverLng, driverName,
  phase,
  mini = false,
}: TrackingMapProps) {
  if (phase === 'none') return null;

  const mapHeight = mini ? 170 : 300;
  const iconColor = phase === 'driving' ? '#7C3AED' : Colors.primary;

  // Escolhe coordenada mais relevante para o phase atual
  const lat = phase === 'pickup'
    ? (restaurantLat ?? clientLat ?? driverLat)
    : phase === 'driving'
    ? (driverLat ?? clientLat)
    : (clientLat ?? restaurantLat);
  const lng = phase === 'pickup'
    ? (restaurantLng ?? clientLng ?? driverLng)
    : phase === 'driving'
    ? (driverLng ?? clientLng)
    : (clientLng ?? restaurantLng);

  const hasCoords = lat != null && lng != null;

  return (
    <View style={[s.wrap, mini && s.wrapMini]}>
      {/* Cabeçalho */}
      <View style={[s.header, mini && s.headerMini]}>
        <MaterialIcons
          name={phase === 'driving' ? 'delivery-dining' : phase === 'pickup' ? 'two-wheeler' : 'map'}
          size={mini ? 14 : 16}
          color={iconColor}
        />
        <Text style={[s.headerText, phase === 'driving' && { color: '#7C3AED' }, mini && { fontSize: 11 }]}>
          {PHASE_LABELS[phase]}
        </Text>
        {!hasCoords && <ActivityIndicator size="small" color={Colors.primary} style={{ marginLeft: 4 }} />}
      </View>

      {/* Mapa embutido */}
      <View style={{ height: mapHeight, overflow: 'hidden' }}>
        {hasCoords
          ? <EmbedMap lat={lat!} lng={lng!} height={mapHeight} />
          : (
            <View style={s.locating}>
              <MaterialIcons name="location-searching" size={28} color={Colors.border} />
              <Text style={s.locatingText}>Localizando endereço no mapa…</Text>
            </View>
          )
        }
      </View>

      {/* Legenda */}
      {hasCoords && (
        <View style={[s.legend, mini && s.legendMini]}>
          {(restaurantLat != null) && (
            <View style={s.legendItem}>
              <View style={[s.dot, { backgroundColor: Colors.primary }]} />
              <Text style={[s.legendText, mini && { fontSize: 11 }]}>Restaurante</Text>
            </View>
          )}
          {(clientLat != null) && (
            <View style={s.legendItem}>
              <View style={[s.dot, { backgroundColor: '#16A34A' }]} />
              <Text style={[s.legendText, mini && { fontSize: 11 }]}>Seu endereço</Text>
            </View>
          )}
          {(driverLat != null) && (
            <View style={s.legendItem}>
              <View style={[s.dot, { backgroundColor: '#7C3AED' }]} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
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

const s = StyleSheet.create({
  wrap:          { marginHorizontal: 16, marginBottom: 12, borderRadius: Radius.lg, overflow: 'hidden', backgroundColor: '#fff', ...Shadow.sm },
  wrapMini:      { marginBottom: 8 },
  header:        { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 10, paddingBottom: 8 },
  headerMini:    { padding: 8, paddingBottom: 6 },
  headerText:    { flex: 1, fontSize: 12, fontFamily: Fonts.semiBold, color: Colors.primary },
  locating:      { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: '#F9FAFB' },
  locatingText:  { fontSize: 13, fontFamily: Fonts.regular, color: Colors.textSecondary },
  legend:        { flexDirection: 'row', gap: 12, padding: 10, flexWrap: 'wrap', borderTopWidth: 1, borderTopColor: '#f0f0f0' },
  legendMini:    { padding: 7, gap: 10 },
  legendItem:    { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot:           { width: 9, height: 9, borderRadius: 5 },
  legendText:    { fontSize: 12, fontFamily: Fonts.regular, color: '#666' },
  liveDot:       { width: 6, height: 6, borderRadius: 3, backgroundColor: '#EF4444' },
});
