import React from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert,
} from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { Colors, Radius, Shadow, Fonts, Gradient, calcServiceFee, fmtBRL } from '../constants/theme';
import { LinearGradient } from 'expo-linear-gradient';
import { useCart } from '../hooks/useCart';

export default function CartScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    items, restaurantName, totalItems, subtotal,
    deliveryFee, updateQuantity, clearCart,
  } = useCart();

  const serviceFee = items.length > 0 ? calcServiceFee(subtotal) : 0;
  const total = subtotal + (items.length > 0 ? deliveryFee : 0) + serviceFee;

  const handleClear = () => {
    Alert.alert('Limpar carrinho', 'Deseja remover todos os itens?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Limpar', style: 'destructive', onPress: clearCart },
    ]);
  };

  return (
    <View style={styles.container}>
      <LinearGradient colors={Gradient.primary} start={Gradient.start} end={Gradient.end}>
        <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
          <TouchableOpacity
            onPress={() => router.back()}
            hitSlop={10}
            style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' }}
          >
            <MaterialIcons name="arrow-back" size={22} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Meu Carrinho</Text>
          {items.length > 0 ? (
            <TouchableOpacity onPress={handleClear}>
              <Text style={styles.clearText}>Limpar</Text>
            </TouchableOpacity>
          ) : <View style={{ width: 50 }} />}
        </View>
      </LinearGradient>

      {items.length === 0 ? (
        <View style={styles.empty}>
          <MaterialIcons name="shopping-cart" size={72} color={Colors.border} />
          <Text style={styles.emptyTitle}>Carrinho vazio</Text>
          <Text style={styles.emptySubtitle}>
            Adicione itens de um restaurante para começar
          </Text>
          <TouchableOpacity style={styles.browseBtn} onPress={() => router.back()} activeOpacity={0.85}>
            <Text style={styles.browseBtnText}>Ver restaurantes</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 30 }}
          >
            {/* Restaurante */}
            <View style={styles.restName}>
              <MaterialIcons name="storefront" size={16} color={Colors.primary} />
              <Text style={styles.restNameText}>{restaurantName}</Text>
            </View>

            {/* Itens */}
            {items.map(({ product, quantity }) => {
              const key = product.id + (product.customization_key ? `::${product.customization_key}` : '');
              return (
                <View key={key} style={styles.itemCard}>
                  {product.image ? (
                    <Image source={{ uri: product.image }} style={styles.itemImage} contentFit="cover" />
                  ) : (
                    <View style={[styles.itemImage, { backgroundColor: Colors.surface, alignItems: 'center', justifyContent: 'center' }]}>
                      <MaterialIcons name="fastfood" size={24} color={Colors.border} />
                    </View>
                  )}
                  <View style={styles.itemInfo}>
                    <Text style={styles.itemName} numberOfLines={2}>{product.name}</Text>
                    {product.customizations ? (
                      <Text style={{ fontSize: 11, color: Colors.textSecondary, fontFamily: Fonts.regular }} numberOfLines={1}>
                        {product.customizations}
                      </Text>
                    ) : null}
                    <Text style={styles.itemPrice}>R$ {fmtBRL(product.price)}</Text>
                  </View>
                  <View style={styles.qtyRow}>
                    <TouchableOpacity
                      style={styles.qtyBtn}
                      onPress={() => updateQuantity(key, quantity - 1)}
                      activeOpacity={0.8}
                    >
                      <MaterialIcons
                        name={quantity === 1 ? 'delete-outline' : 'remove'}
                        size={18}
                        color={quantity === 1 ? Colors.error : Colors.primary}
                      />
                    </TouchableOpacity>
                    <Text style={styles.qtyText}>{quantity}</Text>
                    <TouchableOpacity
                      style={styles.qtyBtn}
                      onPress={() => updateQuantity(key, quantity + 1)}
                      activeOpacity={0.8}
                    >
                      <MaterialIcons name="add" size={18} color={Colors.primary} />
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}

            {/* Resumo */}
            <View style={styles.summaryCard}>
              <Text style={styles.summaryTitle}>Resumo do pedido</Text>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Subtotal ({totalItems} itens)</Text>
                <Text style={styles.summaryValue}>R$ {fmtBRL(subtotal)}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Taxa de entrega</Text>
                {deliveryFee === 0 ? (
                  <Text style={[styles.summaryValue, { color: Colors.success }]}>Grátis</Text>
                ) : (
                  <Text style={styles.summaryValue}>R$ {fmtBRL(deliveryFee)}</Text>
                )}
              </View>
              <View style={styles.summaryRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Text style={styles.summaryLabel}>Taxa de serviço</Text>
                  <View style={styles.infoBadge}>
                    <Text style={styles.infoBadgeText}>5%</Text>
                  </View>
                </View>
                <Text style={styles.summaryValue}>R$ {fmtBRL(serviceFee)}</Text>
              </View>
              <View style={[styles.summaryRow, styles.totalRow]}>
                <Text style={styles.totalLabel}>Total</Text>
                <Text style={styles.totalValue}>R$ {fmtBRL(total)}</Text>
              </View>
            </View>
          </ScrollView>

          <View style={[styles.checkoutBar, { paddingBottom: insets.bottom + 16 }]}>
            <TouchableOpacity
              style={styles.checkoutBtn}
              onPress={() => router.push('/checkout')}
              activeOpacity={0.9}
            >
              <Text style={styles.checkoutBtnText}>Finalizar pedido</Text>
              <Text style={styles.checkoutBtnTotal}>R$ {fmtBRL(total)}</Text>
            </TouchableOpacity>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.surface },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingBottom: 14,
  },
  headerTitle: { fontSize: 18, fontFamily: Fonts.bold, color: '#fff' },
  clearText: { fontSize: 14, fontFamily: Fonts.semiBold, color: 'rgba(255,255,255,0.85)', width: 50, textAlign: 'right' },

  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 32 },
  emptyTitle: { fontSize: 20, fontFamily: Fonts.bold, color: Colors.text },
  emptySubtitle: { fontSize: 14, fontFamily: Fonts.regular, color: Colors.textSecondary, textAlign: 'center' },
  browseBtn: { backgroundColor: Colors.primary, borderRadius: Radius.md, paddingHorizontal: 32, paddingVertical: 14, marginTop: 8 },
  browseBtnText: { fontSize: 15, fontFamily: Fonts.bold, color: '#fff' },

  restName: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#fff', borderRadius: Radius.md, padding: 12,
  },
  restNameText: { fontSize: 15, fontFamily: Fonts.semiBold, color: Colors.text },

  itemCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#fff', borderRadius: Radius.md, padding: 12, ...Shadow.sm,
  },
  itemImage: { width: 70, height: 70, borderRadius: Radius.sm },
  itemInfo: { flex: 1, gap: 4 },
  itemName: { fontSize: 14, fontFamily: Fonts.semiBold, color: Colors.text },
  itemPrice: { fontSize: 14, fontFamily: Fonts.bold, color: Colors.primary },

  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  qtyBtn: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: Colors.surface, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: Colors.border,
  },
  qtyText: { fontSize: 16, fontFamily: Fonts.bold, color: Colors.text, minWidth: 20, textAlign: 'center' },

  summaryCard: { backgroundColor: '#fff', borderRadius: Radius.md, padding: 16, gap: 10, ...Shadow.sm },
  summaryTitle: { fontSize: 15, fontFamily: Fonts.bold, color: Colors.text, marginBottom: 4 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  summaryLabel: { fontSize: 14, fontFamily: Fonts.regular, color: Colors.textSecondary },
  summaryValue: { fontSize: 14, fontFamily: Fonts.semiBold, color: Colors.text },
  infoBadge: {
    backgroundColor: Colors.primaryBg,
    borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1,
  },
  infoBadgeText: { fontSize: 10, fontFamily: Fonts.bold, color: Colors.primary },
  totalRow: { paddingTop: 10, borderTopWidth: 1, borderTopColor: Colors.border, marginTop: 4 },
  totalLabel: { fontSize: 16, fontFamily: Fonts.bold, color: Colors.text },
  totalValue: { fontSize: 18, fontFamily: Fonts.bold, color: Colors.primary },

  checkoutBar: {
    backgroundColor: '#fff', paddingHorizontal: 16, paddingTop: 12,
    borderTopWidth: 1, borderTopColor: Colors.border,
  },
  checkoutBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: Colors.primary, borderRadius: Radius.md,
    paddingVertical: 16, paddingHorizontal: 24, ...Shadow.md,
  },
  checkoutBtnText: { fontSize: 16, fontFamily: Fonts.bold, color: '#fff' },
  checkoutBtnTotal: { fontSize: 16, fontFamily: Fonts.bold, color: '#fff' },
});
