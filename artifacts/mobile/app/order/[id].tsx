import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  ActivityIndicator, Linking, Alert, Animated,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Radius, Shadow, Fonts } from '../../constants/theme';
import {
  fetchOrderById,
  subscribeToOrder,
  subscribeToDriverLocation,
} from '../../services/orderService';
import { geocodeAddress } from '../../services/geocodeService';
import { useAuth } from '../../hooks/useAuth';
import TrackingMap from '../../components/TrackingMap';

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: string; gradient: [string, string] }> = {
  pending:    { label: 'Aguardando confirmação', color: '#D97706', icon: 'hourglass-empty',  gradient: ['#FEF3C7', '#FDE68A'] },
  confirmed:  { label: 'Pedido confirmado',       color: Colors.primary, icon: 'check-circle',    gradient: ['#FFF7ED', '#FFDAB9'] },
  preparing:  { label: 'Preparando seu pedido',   color: Colors.primary, icon: 'restaurant',      gradient: ['#FFF7ED', '#FFDAB9'] },
  ready:      { label: 'Entregador indo coletar',  color: '#0284C7',      icon: 'two-wheeler',     gradient: ['#EFF6FF', '#BFDBFE'] },
  delivering: { label: 'Saiu para entrega!',      color: '#7C3AED',      icon: 'delivery-dining', gradient: ['#F5F3FF', '#DDD6FE'] },
  delivered:  { label: 'Pedido entregue!',        color: Colors.success, icon: 'celebration',     gradient: ['#ECFDF5', '#A7F3D0'] },
  cancelled:  { label: 'Pedido cancelado',        color: Colors.error,   icon: 'cancel',          gradient: ['#FEF2F2', '#FECACA'] },
};

const STEPS       = ['confirmed', 'preparing', 'ready', 'delivering', 'delivered'];
const STEP_LABELS = ['Confirmado', 'Preparando', 'Coletando', 'A caminho', 'Entregue'];
const MAP_STATUSES = ['confirmed', 'preparing', 'ready', 'delivering'];

const PAYMENT_LABELS: Record<string, string> = {
  pix: 'PIX', card_credit: 'Cartão crédito',
  card_debit: 'Cartão débito', cash: 'Dinheiro',
};

// ─── Progress timeline ────────────────────────────────────────────────────────
function StatusTimeline({ status }: { status: string }) {
  if (status === 'cancelled') return null;
  const current = STEPS.indexOf(status);
  return (
    <View style={s.timeline}>
      <View style={s.tlBar}>
        {STEPS.map((_, i) => {
          const done   = i <= current;
          const active = i === current;
          return (
            <React.Fragment key={i}>
              <View style={[s.tlDot, done && s.tlDotDone, active && s.tlDotActive]}>
                {done && <MaterialIcons name="check" size={11} color="#fff" />}
              </View>
              {i < STEPS.length - 1 && (
                <View style={[s.tlLine, done && i < current && s.tlLineDone]} />
              )}
            </React.Fragment>
          );
        })}
      </View>
      <View style={s.tlLabels}>
        {STEP_LABELS.map((label, i) => (
          <Text
            key={i}
            style={[s.tlLabel, i <= current && { color: Colors.primary, fontFamily: Fonts.semiBold }]}
          >
            {label}
          </Text>
        ))}
      </View>
    </View>
  );
}

// ─── Main screen ─────────────────────────────────────────────────────────────
export default function OrderTrackingScreen() {
  const params  = useLocalSearchParams<{ id: string }>();
  // Garante que id é sempre string (expo-router pode retornar string | string[])
  const id      = Array.isArray(params.id) ? params.id[0] : params.id;
  const router  = useRouter();
  const insets  = useSafeAreaInsets();
  const { user } = useAuth();

  const [order,       setOrder]       = useState<any>(null);
  const [loading,     setLoading]     = useState(true);
  const [loadError,   setLoadError]   = useState<string | null>(null);
  const [driverLat,   setDriverLat]   = useState<number | null>(null);
  const [driverLng,   setDriverLng]   = useState<number | null>(null);
  const [statusNotif, setStatusNotif] = useState<{ label: string; color: string; icon: string } | null>(null);
  const notifAnim    = useRef(new Animated.Value(-80)).current;
  const notifTimer   = useRef<any>(null);
  const prevStatus   = useRef<string | null>(null);
  const [clientLat, setClientLat] = useState<number | null>(null);
  const [clientLng, setClientLng] = useState<number | null>(null);
  const [restLat,   setRestLat]   = useState<number | null>(null);
  const [restLng,   setRestLng]   = useState<number | null>(null);
  const geocodedRef     = useRef(false);
  const restGeocodedRef = useRef(false);

  const orderChannelRef  = useRef<any>(null);
  const driverChannelRef = useRef<any>(null);

  const loadOrder = useCallback(async () => {
    if (!user || !id) return;
    try {
      const found = await fetchOrderById(id, user.id);
      if (found) {
        setOrder(found);
        setLoadError(null);
        if (found.driver_lat != null) setDriverLat(found.driver_lat);
        if (found.driver_lng != null) setDriverLng(found.driver_lng);
      } else {
        setLoadError('Pedido não encontrado ou você não tem permissão para vê-lo.');
      }
    } catch (err: any) {
      console.error('[OrderTracking] loadOrder error:', err);
      setLoadError(err?.message || 'Erro ao carregar pedido. Verifique sua conexão.');
    } finally {
      setLoading(false);
    }
  }, [user, id]);

  useEffect(() => { loadOrder(); }, [loadOrder]);

  // Geocode delivery address for client pin (runs once when address is known)
  useEffect(() => {
    if (!order?.delivery_address || geocodedRef.current) return;
    geocodedRef.current = true;
    geocodeAddress(order.delivery_address).then((coords) => {
      if (coords) {
        setClientLat(coords.lat);
        setClientLng(coords.lng);
      }
    });
  }, [order?.delivery_address]);

  // Restaurant coordinates: use DB values or geocode by name (runs once)
  useEffect(() => {
    if (!order || restGeocodedRef.current) return;
    // DB has coordinates — use them directly
    if (order.restaurant_lat != null && order.restaurant_lng != null) {
      setRestLat(order.restaurant_lat);
      setRestLng(order.restaurant_lng);
      restGeocodedRef.current = true;
      return;
    }
    // No DB coordinates — geocode by restaurant name
    if (!order.restaurant_name) return;
    restGeocodedRef.current = true;
    geocodeAddress(order.restaurant_name).then((coords) => {
      if (coords) {
        setRestLat(coords.lat);
        setRestLng(coords.lng);
      }
    });
  }, [order?.restaurant_lat, order?.restaurant_lng, order?.restaurant_name]);

  // Subscribe to order status updates
  useEffect(() => {
    if (!id) return;
    orderChannelRef.current = subscribeToOrder(id, (updated: any) => {
      setOrder((prev: any) => {
        if (!prev) return prev;
        // If driver_id was just assigned or status changed, do a full reload
        // to get joined driver name/phone/lat/lng fields
        const driverChanged = updated.driver_id && updated.driver_id !== prev.driver_id;
        const statusChanged = updated.status && updated.status !== prev.status;
        if (driverChanged || statusChanged) {
          setTimeout(() => loadOrder(), 300);
        }
        return { ...prev, ...updated };
      });
    }, 'detail');
    return () => { orderChannelRef.current?.unsubscribe?.(); };
  }, [id, loadOrder]);

  // Subscribe to driver real-time location
  useEffect(() => {
    const driverRecordId = order?.driver_record_id;
    if (!driverRecordId) return;
    driverChannelRef.current?.unsubscribe?.();
    driverChannelRef.current = subscribeToDriverLocation(driverRecordId, (lat, lng) => {
      setDriverLat(lat);
      setDriverLng(lng);
    });
    return () => { driverChannelRef.current?.unsubscribe?.(); };
  }, [order?.driver_record_id]);

  // Poll every 15s
  useEffect(() => {
    const interval = setInterval(loadOrder, 15000);
    return () => clearInterval(interval);
  }, [loadOrder]);

  // Notificação quando status muda
  useEffect(() => {
    if (!order?.status) return;
    const prev = prevStatus.current;
    prevStatus.current = order.status;
    if (prev && prev !== order.status) {
      const cfgNew = STATUS_CONFIG[order.status];
      if (!cfgNew) return;
      setStatusNotif({ label: cfgNew.label, color: cfgNew.color, icon: cfgNew.icon });
      notifAnim.setValue(-80);
      Animated.spring(notifAnim, { toValue: 0, useNativeDriver: false, friction: 8 }).start();
      clearTimeout(notifTimer.current);
      notifTimer.current = setTimeout(() => {
        Animated.timing(notifAnim, { toValue: -80, useNativeDriver: false, duration: 300 }).start(() => setStatusNotif(null));
      }, 4000);
    }
  }, [order?.status]);

  const cfg = STATUS_CONFIG[order?.status] || STATUS_CONFIG['pending'];

  // Map phase logic — 4 estados possíveis:
  //  none    → sem mapa (pending / delivered / cancelled)
  //  waiting → restaurante + cliente (confirmado/preparando sem entregador)
  //  pickup  → entregador + restaurante (status=ready, entregador indo coletar)
  //  driving → entregador + cliente + restaurante (status=delivering, indo entregar)
  const mapPhase: 'none' | 'waiting' | 'pickup' | 'driving' = (() => {
    if (!order?.status) return 'none';
    if (!MAP_STATUSES.includes(order.status)) return 'none';
    if (order.status === 'ready'      && order.driver_record_id) return 'pickup';
    if (order.status === 'delivering' && order.driver_record_id) return 'driving';
    return 'waiting';
  })();

  const callPhone = (phone: string | null | undefined) => {
    if (!phone) return;
    const clean = phone.replace(/\D/g, '');
    Linking.openURL(`tel:${clean}`).catch(() =>
      Alert.alert('Erro', 'Não foi possível abrir o discador.')
    );
  };

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' }}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (!order) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, backgroundColor: '#fff' }}>
        <MaterialIcons name="receipt-long" size={64} color={Colors.border} />
        <Text style={{ fontSize: 18, fontFamily: Fonts.bold, color: Colors.text }}>
          {loadError ? 'Erro ao carregar pedido' : 'Pedido não encontrado'}
        </Text>
        {loadError && (
          <Text style={{ fontSize: 13, fontFamily: Fonts.regular, color: Colors.error, textAlign: 'center' }}>
            {loadError}
          </Text>
        )}
        <TouchableOpacity
          onPress={loadError ? loadOrder : () => router.replace('/(tabs)/orders')}
          style={{ backgroundColor: Colors.primary, borderRadius: Radius.md, paddingHorizontal: 24, paddingVertical: 12 }}
        >
          <Text style={{ color: '#fff', fontFamily: Fonts.bold }}>
            {loadError ? 'Tentar novamente' : 'Ver meus pedidos'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => router.replace('/(tabs)/orders')}>
          <Text style={{ fontSize: 13, color: Colors.textSecondary, fontFamily: Fonts.regular }}>Voltar para pedidos</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={s.container}>
      {/* Banner de notificação de status */}
      {statusNotif && (
        <Animated.View
          style={[
            s.statusBanner,
            { top: insets.top + 8, backgroundColor: statusNotif.color, transform: [{ translateY: notifAnim }] },
          ]}
        >
          <MaterialIcons name={statusNotif.icon as any} size={18} color="#fff" />
          <Text style={s.statusBannerText}>{statusNotif.label}</Text>
        </Animated.View>
      )}

      <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={{ paddingTop: insets.top }}>
        <View style={s.header}>
          <TouchableOpacity onPress={() => router.replace('/(tabs)/orders')} hitSlop={12}>
            <MaterialIcons name="arrow-back" size={24} color="#fff" />
          </TouchableOpacity>
          <View style={{ alignItems: 'center' }}>
            <Text style={s.headerTitle}>Acompanhar pedido</Text>
            <Text style={s.headerSub}>#{order.id?.slice(0, 8).toUpperCase()}</Text>
          </View>
          <View style={{ width: 34 }} />
        </View>
      </LinearGradient>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>

        {/* Status */}
        <LinearGradient colors={cfg.gradient} style={s.statusCard}>
          <View style={[s.statusIconWrap, { backgroundColor: cfg.color + '22' }]}>
            <MaterialIcons name={cfg.icon as any} size={36} color={cfg.color} />
          </View>
          <Text style={[s.statusLabel, { color: cfg.color }]}>{cfg.label}</Text>
          {order.estimated_minutes && order.status !== 'delivered' && order.status !== 'cancelled' && (
            <View style={s.etaRow}>
              <MaterialIcons name="access-time" size={14} color={cfg.color} />
              <Text style={[s.etaText, { color: cfg.color }]}>
                Previsão: {order.estimated_minutes} minutos
              </Text>
            </View>
          )}
        </LinearGradient>

        {/* Timeline — progresso acima do mapa */}
        {order.status !== 'cancelled' && (
          <View style={s.card}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <Text style={s.cardTitle}>Progresso do pedido</Text>
              <View style={s.orderNumBadge}>
                <Text style={s.orderNumText}>#{order.id?.slice(0, 8).toUpperCase()}</Text>
              </View>
            </View>
            <StatusTimeline status={order.status} />
          </View>
        )}

        {/* MAPA — maior, aparece depois do progresso */}
        <TrackingMap
          restaurantLat={restLat}
          restaurantLng={restLng}
          restaurantName={order.restaurant_name}
          clientLat={clientLat}
          clientLng={clientLng}
          driverLat={driverLat}
          driverLng={driverLng}
          driverName={order.driver_name}
          phase={mapPhase}
        />

        {/* Restaurante */}
        <View style={s.card}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <Text style={s.cardTitle}>Restaurante</Text>
            <View style={s.orderNumBadge}>
              <Text style={s.orderNumText}>#{order.id?.slice(0, 8).toUpperCase()}</Text>
            </View>
          </View>
          <View style={s.contactRow}>
            <View style={[s.contactIcon, { backgroundColor: Colors.primary + '14' }]}>
              <MaterialIcons name="storefront" size={22} color={Colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.contactName}>{order.restaurant_name}</Text>
              {order.restaurant_phone
                ? <Text style={s.contactPhone}>{order.restaurant_phone}</Text>
                : <Text style={[s.contactPhone, { color: Colors.textLight }]}>Toque para ligar</Text>
              }
            </View>
            <TouchableOpacity
              style={[s.callBtn, { backgroundColor: order.restaurant_phone ? Colors.primary + '14' : Colors.border }]}
              onPress={() => {
                if (order.restaurant_phone) {
                  callPhone(order.restaurant_phone);
                } else {
                  Alert.alert('Sem telefone', 'O restaurante não cadastrou um número de telefone.');
                }
              }}
              activeOpacity={0.8}
            >
              <MaterialIcons name="phone" size={18} color={order.restaurant_phone ? Colors.primary : Colors.textLight} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Entregador */}
        {order.driver_name && (
          <View style={s.card}>
            <Text style={s.cardTitle}>Entregador</Text>
            <View style={s.contactRow}>
              <View style={[s.contactIcon, { backgroundColor: '#7C3AED14' }]}>
                <MaterialIcons name="delivery-dining" size={22} color="#7C3AED" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.contactName}>{order.driver_name}</Text>
                {order.driver_phone && <Text style={s.contactPhone}>{order.driver_phone}</Text>}
                {(driverLat != null || order.driver_lat != null) && (
                  <View style={s.liveRow}>
                    <View style={s.liveDot} />
                    <Text style={s.liveText}>Localização em tempo real</Text>
                  </View>
                )}
              </View>
              {order.driver_phone && (
                <TouchableOpacity
                  style={[s.callBtn, { backgroundColor: '#7C3AED14' }]}
                  onPress={() => callPhone(order.driver_phone)}
                  activeOpacity={0.8}
                >
                  <MaterialIcons name="phone" size={18} color="#7C3AED" />
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}

        {/* Itens */}
        <View style={s.card}>
          <Text style={s.cardTitle}>Itens do pedido</Text>
          {(order.order_items || []).map((item: any, i: number) => (
            <View key={i} style={s.itemRow}>
              <View style={s.itemQtyBadge}>
                <Text style={s.itemQty}>{item.quantity}</Text>
              </View>
              <Text style={s.itemName} numberOfLines={1}>{item.product_name}</Text>
              <Text style={s.itemPrice}>R$ {(item.unit_price * item.quantity).toFixed(2)}</Text>
            </View>
          ))}
        </View>

        {/* Entrega */}
        <View style={s.card}>
          <Text style={s.cardTitle}>Entrega</Text>
          <View style={s.infoRow}>
            <MaterialIcons name="location-on" size={16} color={Colors.primary} />
            <Text style={s.infoVal}>{order.delivery_address || 'Endereço não informado'}</Text>
          </View>
          <View style={[s.infoRow, { marginTop: 8 }]}>
            <MaterialIcons
              name={order.payment_method === 'pix' ? 'qr-code-2' : 'credit-card'}
              size={16}
              color={Colors.primary}
            />
            <Text style={s.infoVal}>{PAYMENT_LABELS[order.payment_method] || order.payment_method}</Text>
          </View>
        </View>

        {/* Totais */}
        <View style={s.card}>
          <Text style={s.cardTitle}>Resumo</Text>
          <View style={s.sumRow}>
            <Text style={s.sumLabel}>Subtotal</Text>
            <Text style={s.sumVal}>R$ {order.subtotal?.toFixed(2)}</Text>
          </View>
          <View style={s.sumRow}>
            <Text style={s.sumLabel}>Taxa de entrega</Text>
            <Text style={s.sumVal}>R$ {order.delivery_fee?.toFixed(2)}</Text>
          </View>
          <View style={[s.sumRow, s.totalRow]}>
            <Text style={s.totalLabel}>Total</Text>
            <Text style={s.totalVal}>R$ {order.total?.toFixed(2)}</Text>
          </View>
        </View>

        <TouchableOpacity
          style={s.ordersBtn}
          onPress={() => router.replace('/(tabs)/orders')}
          activeOpacity={0.85}
        >
          <MaterialIcons name="receipt-long" size={18} color={Colors.primary} />
          <Text style={s.ordersBtnText}>Ver todos os pedidos</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  container:       { flex: 1, backgroundColor: Colors.surface },
  header:          { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 14, paddingTop: 8 },
  headerTitle:     { fontSize: 17, fontFamily: Fonts.bold, color: '#fff' },
  headerSub:       { fontSize: 11, fontFamily: Fonts.semiBold, color: 'rgba(255,255,255,0.75)', marginTop: 1 },
  statusCard:      { margin: 16, borderRadius: Radius.lg, padding: 20, alignItems: 'center', gap: 8 },
  statusIconWrap:  { width: 68, height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  statusLabel:     { fontSize: 18, fontFamily: Fonts.extraBold, textAlign: 'center' },
  etaRow:          { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  etaText:         { fontSize: 13, fontFamily: Fonts.semiBold },
  // Cards
  card:            { backgroundColor: '#fff', marginHorizontal: 16, marginBottom: 12, borderRadius: Radius.lg, padding: 16, ...Shadow.sm },
  cardTitle:       { fontSize: 12, fontFamily: Fonts.bold, color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 12 },
  // Timeline
  timeline:        { gap: 6 },
  tlBar:           { flexDirection: 'row', alignItems: 'center' },
  tlDot:           { width: 26, height: 26, borderRadius: 13, backgroundColor: Colors.border, borderWidth: 1.5, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' },
  tlDotDone:       { backgroundColor: Colors.primary, borderColor: Colors.primary },
  tlDotActive:     { borderWidth: 2.5 },
  tlLine:          { flex: 1, height: 2, backgroundColor: Colors.border },
  tlLineDone:      { backgroundColor: Colors.primary },
  tlLabels:        { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 2, marginTop: 4 },
  tlLabel:         { fontSize: 10, fontFamily: Fonts.regular, color: Colors.textLight, textAlign: 'center', flex: 1 },
  // Contacts
  contactRow:      { flexDirection: 'row', alignItems: 'center', gap: 12 },
  contactIcon:     { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  contactName:     { fontSize: 15, fontFamily: Fonts.bold, color: Colors.text },
  contactPhone:    { fontSize: 12, fontFamily: Fonts.regular, color: Colors.textSecondary, marginTop: 1 },
  callBtn:         { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  liveRow:         { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
  liveDot:         { width: 7, height: 7, borderRadius: 4, backgroundColor: Colors.success },
  orderNumBadge:   { backgroundColor: Colors.primary + '18', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 3 },
  orderNumText:    { fontSize: 12, fontFamily: Fonts.bold, color: Colors.primary, letterSpacing: 0.5 },
  liveText:        { fontSize: 11, fontFamily: Fonts.semiBold, color: Colors.success },
  // Items
  itemRow:         { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 5 },
  itemQtyBadge:    { width: 26, height: 26, borderRadius: 8, backgroundColor: Colors.primary + '14', alignItems: 'center', justifyContent: 'center' },
  itemQty:         { fontSize: 12, fontFamily: Fonts.bold, color: Colors.primary },
  itemName:        { flex: 1, fontSize: 14, fontFamily: Fonts.regular, color: Colors.text },
  itemPrice:       { fontSize: 14, fontFamily: Fonts.semiBold, color: Colors.text },
  infoRow:         { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  infoVal:         { flex: 1, fontSize: 14, fontFamily: Fonts.regular, color: Colors.text, lineHeight: 20 },
  sumRow:          { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  totalRow:        { borderTopWidth: 1, borderTopColor: Colors.border, marginTop: 4, paddingTop: 10 },
  sumLabel:        { fontSize: 14, fontFamily: Fonts.regular, color: Colors.textSecondary },
  sumVal:          { fontSize: 14, fontFamily: Fonts.semiBold, color: Colors.text },
  totalLabel:      { fontSize: 16, fontFamily: Fonts.bold, color: Colors.text },
  totalVal:        { fontSize: 18, fontFamily: Fonts.bold, color: Colors.primary },
  ordersBtn:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginHorizontal: 16, marginTop: 4, padding: 14, backgroundColor: '#fff', borderRadius: Radius.md, borderWidth: 1.5, borderColor: Colors.primary + '40' },
  ordersBtnText:   { fontSize: 14, fontFamily: Fonts.semiBold, color: Colors.primary },
  statusBanner:    { position: 'absolute', zIndex: 100, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: Radius.md, paddingHorizontal: 16, paddingVertical: 12, ...Shadow.sm },
  statusBannerText:{ flex: 1, fontSize: 14, fontFamily: Fonts.bold, color: '#fff' },
});
