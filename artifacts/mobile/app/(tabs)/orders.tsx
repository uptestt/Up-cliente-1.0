import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, FlatList, ActivityIndicator,
  Modal, TextInput, Alert, Linking,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../../hooks/useAuth';
import { Colors, Radius, Shadow, Fonts, Gradient } from '../../constants/theme';
import { fetchUserOrders, subscribeToOrder, submitDriverReview } from '../../services/orderService';

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: string }> = {
  pending:    { label: 'Aguardando',       color: Colors.warning, icon: 'hourglass-empty' },
  confirmed:  { label: 'Confirmado',       color: Colors.primary, icon: 'check-circle' },
  preparing:  { label: 'Preparando',      color: Colors.primary, icon: 'restaurant' },
  ready:      { label: 'Pronto',          color: Colors.success, icon: 'done-all' },
  delivering: { label: 'Saiu para entrega', color: '#7C3AED', icon: 'delivery-dining' },
  delivered:  { label: 'Entregue',        color: Colors.success, icon: 'check-circle' },
  cancelled:  { label: 'Cancelado',       color: Colors.error,   icon: 'cancel' },
};

const PAYMENT_LABELS: Record<string, string> = {
  pix: 'PIX',
  card_credit: 'Cartão crédito',
  card_debit: 'Cartão débito',
  cash: 'Dinheiro',
};

function StatusTimeline({ status }: { status: string }) {
  const steps = ['confirmed', 'preparing', 'delivering', 'delivered'];
  if (status === 'cancelled') {
    return (
      <View style={tl.cancelled}>
        <MaterialIcons name="cancel" size={14} color={Colors.error} />
        <Text style={tl.cancelledText}>Pedido cancelado</Text>
      </View>
    );
  }
  const current = steps.indexOf(status);
  const labels = ['Confirmado', 'Preparando', 'Saiu', 'Entregue'];
  return (
    <View style={tl.wrap}>
      <View style={tl.bar}>
        {steps.map((_, i) => {
          const done = i <= current;
          return (
            <React.Fragment key={i}>
              <View style={[tl.dot, done && tl.dotDone]}>
                {done && <MaterialIcons name="check" size={10} color="#fff" />}
              </View>
              {i < steps.length - 1 && <View style={[tl.line, done && i < current && tl.lineDone]} />}
            </React.Fragment>
          );
        })}
      </View>
      <View style={tl.labels}>
        {labels.map((label, i) => (
          <Text key={i} style={[tl.label, i <= current && { color: Colors.primary, fontFamily: Fonts.semiBold }]}>{label}</Text>
        ))}
      </View>
    </View>
  );
}

const tl = StyleSheet.create({
  wrap: { marginTop: 14, gap: 4 },
  bar: { flexDirection: 'row', alignItems: 'center' },
  dot: { width: 24, height: 24, borderRadius: 12, backgroundColor: Colors.border, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: Colors.border },
  dotDone: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  line: { flex: 1, height: 2, backgroundColor: Colors.border },
  lineDone: { backgroundColor: Colors.primary },
  labels: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 2 },
  label: { fontSize: 9, fontFamily: Fonts.regular, color: Colors.textLight, textAlign: 'center', flex: 1 },
  cancelled: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10, backgroundColor: Colors.error + '12', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, alignSelf: 'flex-start' },
  cancelledText: { fontSize: 13, color: Colors.error, fontFamily: Fonts.semiBold },
});

function StarRow({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'center' }}>
      {[1, 2, 3, 4, 5].map((star) => (
        <TouchableOpacity key={star} onPress={() => onChange(star)} hitSlop={8}>
          <MaterialIcons name={star <= value ? 'star' : 'star-outline'} size={38} color={star <= value ? '#F59E0B' : Colors.border} />
        </TouchableOpacity>
      ))}
    </View>
  );
}

function RatingModal({ visible, order, userId, onClose, onDone }: { visible: boolean; order: any; userId: string; onClose: () => void; onDone: () => void }) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    const ok = await submitDriverReview({ order_id: order?.id, client_id: userId, driver_id: order?.driver_id, rating, comment });
    setSaving(false);
    if (ok) {
      onDone();
    } else {
      Alert.alert('Aviso', 'Não foi possível salvar sua avaliação agora, mas obrigado pelo feedback!');
      onDone();
    }
  };

  const ratingLabels = ['', 'Péssimo', 'Ruim', 'Regular', 'Bom', 'Excelente'];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={rm.backdrop}>
        <View style={rm.sheet}>
          <View style={rm.handle} />
          <View style={rm.iconWrap}>
            <MaterialIcons name="delivery-dining" size={44} color={Colors.primary} />
          </View>
          <Text style={rm.title}>Avaliar entregador</Text>
          <Text style={rm.sub}>
            {order?.restaurant_name ? `Pedido do ${order.restaurant_name}` : 'Como foi a sua entrega?'}
          </Text>
          <StarRow value={rating} onChange={setRating} />
          {rating > 0 && <Text style={rm.ratingLabel}>{ratingLabels[rating]}</Text>}
          <TextInput
            style={rm.commentInput}
            placeholder="Deixe um comentário (opcional)"
            placeholderTextColor={Colors.textLight}
            value={comment}
            onChangeText={setComment}
            multiline
            numberOfLines={3}
          />
          <View style={rm.btnRow}>
            <TouchableOpacity style={rm.skipBtn} onPress={onClose} activeOpacity={0.8}>
              <Text style={rm.skipText}>Pular</Text>
            </TouchableOpacity>
            <TouchableOpacity style={rm.submitBtn} onPress={submit} disabled={saving} activeOpacity={0.88}>
              {saving ? <ActivityIndicator color="#fff" size="small" /> : (
                <>
                  <MaterialIcons name="check" size={18} color="#fff" />
                  <Text style={rm.submitText}>Enviar avaliação</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const rm = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingBottom: 40, paddingHorizontal: 24, paddingTop: 16, gap: 16 },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: Colors.border, alignSelf: 'center', marginBottom: 8 },
  iconWrap: { width: 72, height: 72, borderRadius: 36, backgroundColor: Colors.primary + '15', alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  title: { fontSize: 20, fontFamily: Fonts.extraBold, color: Colors.text, textAlign: 'center' },
  sub: { fontSize: 13, fontFamily: Fonts.regular, color: Colors.textSecondary, textAlign: 'center', marginTop: -8 },
  ratingLabel: { fontSize: 15, fontFamily: Fonts.bold, color: Colors.primary, textAlign: 'center', marginTop: -6 },
  commentInput: { backgroundColor: Colors.surface, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, padding: 14, fontSize: 14, fontFamily: Fonts.regular, color: Colors.text, height: 80, textAlignVertical: 'top' },
  btnRow: { flexDirection: 'row', gap: 12 },
  skipBtn: { flex: 0.35, height: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  skipText: { fontSize: 14, fontFamily: Fonts.semiBold, color: Colors.textSecondary },
  submitBtn: { flex: 0.65, height: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.primary, flexDirection: 'row', gap: 8, shadowColor: Colors.primary, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 4 },
  submitText: { fontSize: 15, fontFamily: Fonts.bold, color: '#fff' },
});

const ACTIVE_STATUSES = ['confirmed', 'preparing', 'ready', 'delivering'];

function CallButton({ phone, restaurantName }: { phone: string; restaurantName: string }) {
  const handleCall = () => {
    const clean = phone.replace(/\D/g, '');
    Linking.openURL(`tel:${clean}`).catch(() =>
      Alert.alert('Erro', 'Não foi possível abrir o discador.')
    );
  };

  return (
    <TouchableOpacity style={ph.btn} onPress={handleCall} activeOpacity={0.82}>
      <View style={ph.iconWrap}>
        <MaterialIcons name="phone" size={18} color="#fff" />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={ph.label}>Falar com o restaurante</Text>
        <Text style={ph.number} numberOfLines={1}>{phone}</Text>
      </View>
      <MaterialIcons name="chevron-right" size={20} color="#2E7D32" />
    </TouchableOpacity>
  );
}

const ph = StyleSheet.create({
  btn: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#E8F5E9', borderRadius: 12,
    paddingVertical: 10, paddingHorizontal: 12,
    borderWidth: 1, borderColor: '#A5D6A7',
    marginTop: 12,
  },
  iconWrap: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: '#2E7D32',
    alignItems: 'center', justifyContent: 'center',
  },
  label: { fontSize: 13, fontFamily: Fonts.semiBold, color: '#1B5E20' },
  number: { fontSize: 12, fontFamily: Fonts.regular, color: '#388E3C', marginTop: 1 },
});

function OrderCard({ order, userId, onRate }: { order: any; userId: string; onRate: (order: any) => void }) {
  const router = useRouter();
  const cfg = STATUS_CONFIG[order.status] || STATUS_CONFIG.pending;
  const date = new Date(order.created_at).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  const isDelivered = order.status === 'delivered';
  const isActive = ACTIVE_STATUSES.includes(order.status);
  const payLabel = PAYMENT_LABELS[order.payment_method] || order.payment_method || '';
  const showCall = isActive && order.restaurant_phone;

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.restaurantName}>{order.restaurant_name}</Text>
          <Text style={styles.date}>{date}</Text>
          {payLabel ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
              <MaterialIcons name="payments" size={12} color={Colors.textLight} />
              <Text style={{ fontSize: 11, fontFamily: Fonts.regular, color: Colors.textLight }}>{payLabel}</Text>
            </View>
          ) : null}
        </View>
        <View style={[styles.statusBadge, { backgroundColor: cfg.color + '18' }]}>
          <MaterialIcons name={cfg.icon as any} size={13} color={cfg.color} />
          <Text style={[styles.statusText, { color: cfg.color }]}>{cfg.label}</Text>
        </View>
      </View>

      <StatusTimeline status={order.status} />

      {/* Botão de ligar — aparece quando o pedido está ativo e restaurante tem telefone */}
      {showCall && (
        <CallButton phone={order.restaurant_phone} restaurantName={order.restaurant_name} />
      )}

      {order.order_items && order.order_items.length > 0 ? (
        <View style={styles.items}>
          {order.order_items.slice(0, 2).map((item: any, idx: number) => (
            <View key={idx} style={styles.itemRow}>
              <Text style={styles.itemQty}>{item.quantity}x</Text>
              <Text style={styles.item}>{item.product_name}</Text>
              <Text style={styles.itemPrice}>R$ {(item.unit_price * item.quantity).toFixed(2)}</Text>
            </View>
          ))}
          {order.order_items.length > 2 ? (
            <Text style={styles.more}>+{order.order_items.length - 2} itens</Text>
          ) : null}
        </View>
      ) : null}

      <View style={styles.footer}>
        <Text style={styles.total}>R$ {order.total?.toFixed(2)}</Text>
        {isActive ? (
          <TouchableOpacity
            onPress={() => router.push({ pathname: '/order/[id]', params: { id: order.id } })}
            activeOpacity={0.8}
            style={styles.trackBtn}
          >
            <MaterialIcons name="delivery-dining" size={15} color="#fff" />
            <Text style={styles.trackText}>Rastrear</Text>
          </TouchableOpacity>
        ) : isDelivered && !order.reviewed ? (
          <TouchableOpacity onPress={() => onRate(order)} activeOpacity={0.75} style={styles.rateBtn}>
            <MaterialIcons name="star" size={14} color={Colors.star} />
            <Text style={styles.rateText}>Avaliar entregador</Text>
          </TouchableOpacity>
        ) : isDelivered && order.reviewed ? (
          <View style={styles.reviewedBadge}>
            <MaterialIcons name="check-circle" size={14} color={Colors.success} />
            <Text style={{ fontSize: 12, fontFamily: Fonts.semiBold, color: Colors.success }}>Avaliado</Text>
          </View>
        ) : null}
      </View>

      {order.delivery_address ? (
        <View style={styles.addrRow}>
          <MaterialIcons name="location-on" size={12} color={Colors.textLight} />
          <Text style={styles.addrText} numberOfLines={1}>{order.delivery_address}</Text>
        </View>
      ) : null}
    </View>
  );
}

export default function OrdersScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [ratingOrder, setRatingOrder] = useState<any>(null);

  const load = useCallback(async () => {
    if (!user) { setLoading(false); return; }
    setLoading(true);
    const data = await fetchUserOrders(user.id);
    setOrders(data as any[]);
    setLoading(false);
  }, [user]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!user || orders.length === 0) return;
    const channels = orders
      .filter((o) => !['delivered', 'cancelled'].includes(o.status))
      .map((o) =>
        subscribeToOrder(
          o.id,
          (updated) => setOrders((prev) => prev.map((ord) => ord.id === updated.id ? { ...ord, ...updated } : ord)),
          'list',
        )
      );
    return () => channels.forEach((ch) => ch.unsubscribe());
  }, [user, orders.length]);

  const handleRatingDone = useCallback(() => {
    if (ratingOrder) {
      setOrders((prev) => prev.map((o) => o.id === ratingOrder.id ? { ...o, reviewed: true } : o));
    }
    setRatingOrder(null);
  }, [ratingOrder]);

  return (
    <View style={styles.container}>
      <LinearGradient colors={Gradient.primary} start={Gradient.start} end={Gradient.end} style={{ paddingTop: insets.top }}>
        <View style={{ paddingHorizontal: 20, paddingBottom: 18, paddingTop: 8 }}>
          <Text style={{ fontSize: 22, fontFamily: Fonts.extraBold, color: '#fff' }}>Meus Pedidos</Text>
          <Text style={{ fontSize: 13, fontFamily: Fonts.regular, color: 'rgba(255,255,255,0.82)', marginTop: 2 }}>Acompanhe e avalie suas entregas</Text>
        </View>
      </LinearGradient>

      {!user ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
          <MaterialIcons name="receipt-long" size={56} color={Colors.border} />
          <Text style={{ fontSize: 18, fontFamily: Fonts.bold, color: Colors.text }}>Faça login para ver seus pedidos</Text>
        </View>
      ) : loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      ) : (
        <FlatList
          data={orders}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 100 }}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <OrderCard order={item} userId={user.id} onRate={setRatingOrder} />
          )}
          ListEmptyComponent={
            <View style={{ alignItems: 'center', paddingTop: 70, gap: 14 }}>
              <View style={{ width: 90, height: 90, borderRadius: 45, backgroundColor: Colors.border + '50', alignItems: 'center', justifyContent: 'center' }}>
                <MaterialIcons name="receipt-long" size={44} color={Colors.border} />
              </View>
              <Text style={{ fontSize: 18, fontFamily: Fonts.bold, color: Colors.text }}>Nenhum pedido ainda</Text>
              <Text style={{ fontSize: 14, fontFamily: Fonts.regular, color: Colors.textSecondary, textAlign: 'center', paddingHorizontal: 24 }}>
                Faça seu primeiro pedido e ele aparecerá aqui com status em tempo real!
              </Text>
            </View>
          }
        />
      )}

      {ratingOrder && user && (
        <RatingModal
          visible={!!ratingOrder}
          order={ratingOrder}
          userId={user.id}
          onClose={() => setRatingOrder(null)}
          onDone={handleRatingDone}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.surface },
  card: { backgroundColor: '#fff', borderRadius: Radius.lg, padding: 16, ...Shadow.sm, gap: 0 },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  restaurantName: { fontSize: 16, fontFamily: Fonts.bold, color: Colors.text },
  date: { fontSize: 12, fontFamily: Fonts.regular, color: Colors.textSecondary },
  statusBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 5 },
  statusText: { fontSize: 11, fontFamily: Fonts.semiBold },
  items: { marginTop: 14, gap: 4, borderTopWidth: 1, borderTopColor: Colors.border, paddingTop: 10 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  itemQty: { fontSize: 13, fontFamily: Fonts.bold, color: Colors.primary, minWidth: 22 },
  item: { flex: 1, fontSize: 13, fontFamily: Fonts.regular, color: Colors.text },
  itemPrice: { fontSize: 12, fontFamily: Fonts.semiBold, color: Colors.textSecondary },
  more: { fontSize: 12, fontFamily: Fonts.regular, color: Colors.textLight, fontStyle: 'italic' },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: Colors.border },
  total: { fontSize: 18, fontFamily: Fonts.bold, color: Colors.text },
  trackBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: Colors.primary, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
  trackText: { fontSize: 13, fontFamily: Fonts.bold, color: '#fff' },
  rateBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: Colors.star + '15', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: Colors.star + '30' },
  rateText: { fontSize: 13, fontFamily: Fonts.semiBold, color: Colors.star },
  reviewedBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: Colors.success + '12', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7 },
  addrRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8 },
  addrText: { flex: 1, fontSize: 11, fontFamily: Fonts.regular, color: Colors.textLight },
});
