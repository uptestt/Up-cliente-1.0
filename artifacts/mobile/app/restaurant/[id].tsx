import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Alert, Dimensions, ActivityIndicator, Modal, Animated,
  Easing, Platform, PanResponder,
} from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Radius, Shadow, Fonts } from '../../constants/theme';
import {
  fetchRestaurantById, fetchProducts, toggleFavorite, isFavorite,
  fetchProductAddons,
} from '../../services/restaurantService';
import { useCart } from '../../hooks/useCart';
import { useAuth } from '../../hooks/useAuth';

const { width: W, height: H } = Dimensions.get('window');

function cartKey(productId: string, customKey?: string) {
  return productId + (customKey ? `::${customKey}` : '');
}

/* ─────────────── MODAL DE PRODUTO ─────────────── */
function ProductModal({
  product, restaurant, visible, onClose, onAdd,
}: {
  product: any; restaurant: any; visible: boolean;
  onClose: () => void; onAdd: (p: any, qty: number, customizations: string, customKey: string, extraPrice: number) => void;
}) {
  const slideAnim = useRef(new Animated.Value(H)).current;
  const [qty, setQty] = useState(1);
  const [groups, setGroups] = useState<any[]>([]);
  const [addons, setAddons] = useState<any[]>([]);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
  const [addonQtys, setAddonQtys] = useState<Record<string, number>>({});
  const [loadingAddons, setLoadingAddons] = useState(false);

  const changeAddonQty = (id: string, delta: number) => {
    setAddonQtys((prev) => {
      const cur = prev[id] || 0;
      const next = Math.max(0, cur + delta);
      return { ...prev, [id]: next };
    });
  };

  const closeWithAnim = () => {
    Animated.timing(slideAnim, {
      toValue: H, duration: 260, easing: Easing.in(Easing.ease), useNativeDriver: false,
    }).start(() => onClose());
  };

  // PanResponder para deslizar pra baixo e fechar
  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gs) =>
        gs.dy > 6 && Math.abs(gs.dy) > Math.abs(gs.dx),
      onPanResponderMove: (_, gs) => {
        if (gs.dy > 0) slideAnim.setValue(gs.dy);
      },
      onPanResponderRelease: (_, gs) => {
        if (gs.dy > 80 || gs.vy > 0.5) {
          Animated.timing(slideAnim, {
            toValue: H, duration: 220, useNativeDriver: false,
          }).start(() => onClose());
        } else {
          Animated.spring(slideAnim, {
            toValue: 0, tension: 80, friction: 10, useNativeDriver: false,
          }).start();
        }
      },
    })
  ).current;

  useEffect(() => {
    if (visible) {
      setQty(1);
      setSelectedOptions({});
      setAddonQtys({});
      Animated.spring(slideAnim, { toValue: 0, tension: 60, friction: 12, useNativeDriver: false }).start();
      if (product?.id) {
        setLoadingAddons(true);
        fetchProductAddons(product.id).then(({ groups: g, addons: a }) => {
          setGroups(g || []);
          setAddons(a || []);
          setLoadingAddons(false);
        });
      }
    } else {
      slideAnim.setValue(H);
    }
  }, [visible, product?.id]);

  if (!product) return null;

  // Custo dos adicionais com qty
  const addonTotal = addons.reduce((s, a) => s + (a.price || 0) * (addonQtys[a.id] || 0), 0);

  // Quando tem opções (opcao), o preço vem da opção escolhida, não do produto base
  const hasGroups = groups.length > 0;
  const groupTotal = groups.reduce((s, g) => {
    const sel = selectedOptions[g.id];
    const item = (g.addon_items || []).find((i: any) => i.id === sel);
    return s + (item?.price || 0);
  }, 0);
  const hasOpcaoSelected = hasGroups
    ? groups.every((g) => !g.required || !!selectedOptions[g.id])
    : true;

  // Preço unitário: opções definem o preço quando existem
  const unitPrice  = hasGroups
    ? groupTotal + addonTotal
    : product.price + addonTotal;
  const totalPrice = unitPrice * qty;

  const handleAdd = () => {
    const requiredGroup = groups.find((g) => g.required && !selectedOptions[g.id]);
    if (requiredGroup) {
      Alert.alert('Selecione uma opção', `Escolha uma opção em "${requiredGroup.name}"`);
      return;
    }
    const parts: string[] = [];
    groups.forEach((g) => {
      const item = (g.addon_items || []).find((i: any) => i.id === selectedOptions[g.id]);
      if (item) parts.push(item.name);
    });
    addons.forEach((a) => {
      const q = addonQtys[a.id] || 0;
      if (q > 0) parts.push(q > 1 ? `${a.name} ×${q}` : a.name);
    });
    const customizations = parts.join(', ');
    const customKey = parts.join('|');
    // extraPrice: diferença entre o preço final desejado e o produto base
    // Quando tem grupos: preço final = groupTotal + addonTotal
    // Quando não tem:    preço final = product.price + addonTotal
    const extraPrice = hasGroups
      ? (groupTotal + addonTotal) - product.price
      : addonTotal;
    onAdd(product, qty, customizations, customKey, extraPrice);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={closeWithAnim}>
      <View style={ms.overlay}>
        <TouchableOpacity style={StyleSheet.absoluteFill} onPress={closeWithAnim} activeOpacity={1} />
        <Animated.View style={[ms.sheet, { transform: [{ translateY: slideAnim }] }]}>
          {/* Handle com PanResponder — toque e arraste aqui para fechar */}
          <View style={ms.handleArea} {...panResponder.panHandlers}>
            <View style={ms.handle} />
          </View>
          <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
            {/* Imagem */}
            {product.image ? (
              <Image source={{ uri: product.image }} style={ms.heroImg} contentFit="cover" />
            ) : (
              <View style={[ms.heroImg, { backgroundColor: Colors.surface, alignItems: 'center', justifyContent: 'center' }]}>
                <MaterialIcons name="fastfood" size={56} color={Colors.border} />
              </View>
            )}

            {/* Infos */}
            <View style={ms.infoSection}>
              <Text style={ms.productName}>{product.name}</Text>
              {product.description ? <Text style={ms.productDesc}>{product.description}</Text> : null}
              {/* Se tem opções, o preço fica travado nas opções — não mostra base */}
              {groups.length === 0
                ? <Text style={ms.productPrice}>R$ {product.price.toFixed(2)}</Text>
                : (
                  <View style={ms.selectHint}>
                    <MaterialIcons name="touch-app" size={15} color={Colors.primary} />
                    <Text style={ms.selectHintText}>Selecione uma opção abaixo</Text>
                  </View>
                )
              }
            </View>

            {loadingAddons ? (
              <View style={{ paddingVertical: 32, alignItems: 'center' }}>
                <ActivityIndicator color={Colors.primary} />
              </View>
            ) : (
              <>
                {/* Grupos de opções */}
                {groups.map((group) => (
                  <View key={group.id} style={ms.section}>
                    <View style={ms.sectionHeader}>
                      <Text style={ms.sectionTitle}>{group.name}</Text>
                      {group.required && (
                        <View style={ms.requiredBadge}>
                          <Text style={ms.requiredText}>Obrigatório</Text>
                        </View>
                      )}
                    </View>
                    {(group.addon_items || []).map((item: any) => {
                      const selected = selectedOptions[group.id] === item.id;
                      return (
                        <TouchableOpacity
                          key={item.id}
                          style={ms.optionRow}
                          onPress={() => setSelectedOptions((prev) => ({ ...prev, [group.id]: item.id }))}
                          activeOpacity={0.7}
                        >
                          <View style={[ms.radio, selected && ms.radioSelected]}>
                            {selected && <View style={ms.radioDot} />}
                          </View>
                          <Text style={ms.optionName}>{item.name}</Text>
                          {item.price > 0 && (
                            <Text style={ms.optionPrice}>+ R$ {item.price.toFixed(2)}</Text>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ))}

                {/* Adicionais — cada um com controle de quantidade */}
                {addons.length > 0 && (
                  <View style={ms.section}>
                    <View style={ms.sectionHeader}>
                      <Text style={ms.sectionTitle}>Adicionais</Text>
                      <Text style={ms.sectionSub}>Escolha quantos quiser</Text>
                    </View>
                    {addons.map((addon: any) => {
                      const q = addonQtys[addon.id] || 0;
                      return (
                        <View key={addon.id} style={ms.addonRow}>
                          <View style={{ flex: 1 }}>
                            <Text style={ms.optionName}>{addon.name}</Text>
                            {addon.price > 0 && (
                              <Text style={ms.optionPrice}>+ R$ {addon.price.toFixed(2)} cada</Text>
                            )}
                          </View>
                          <View style={ms.qtyInline}>
                            <TouchableOpacity
                              style={[ms.qtyInlineBtn, q === 0 && ms.qtyInlineBtnDisabled]}
                              onPress={() => changeAddonQty(addon.id, -1)}
                              activeOpacity={0.7}
                              disabled={q === 0}
                            >
                              <MaterialIcons name="remove" size={16} color={q === 0 ? '#ccc' : Colors.primary} />
                            </TouchableOpacity>
                            <Text style={ms.qtyInlineNum}>{q}</Text>
                            <TouchableOpacity
                              style={ms.qtyInlineBtn}
                              onPress={() => changeAddonQty(addon.id, 1)}
                              activeOpacity={0.7}
                            >
                              <MaterialIcons name="add" size={16} color={Colors.primary} />
                            </TouchableOpacity>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}
              </>
            )}

            <View style={{ height: 120 }} />
          </ScrollView>

          {/* Footer fixo */}
          <View style={ms.footer}>
            <View style={ms.qtyControl}>
              <TouchableOpacity
                style={ms.qtyBtn}
                onPress={() => setQty((q) => Math.max(1, q - 1))}
                activeOpacity={0.8}
              >
                <MaterialIcons name="remove" size={18} color={qty === 1 ? Colors.border : Colors.primary} />
              </TouchableOpacity>
              <Text style={ms.qtyText}>{qty}</Text>
              <TouchableOpacity style={ms.qtyBtn} onPress={() => setQty((q) => q + 1)} activeOpacity={0.8}>
                <MaterialIcons name="add" size={18} color={Colors.primary} />
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              style={[ms.addBtn, hasGroups && !hasOpcaoSelected && ms.addBtnDisabled]}
              onPress={handleAdd}
              activeOpacity={0.85}
            >
              {hasGroups && !hasOpcaoSelected ? (
                <Text style={ms.addBtnText}>Selecione uma opção</Text>
              ) : (
                <Text style={ms.addBtnText}>Adicionar  •  R$ {totalPrice.toFixed(2)}</Text>
              )}
            </TouchableOpacity>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const ms = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24,
    maxHeight: H * 0.9, overflow: 'hidden',
  },
  handleArea: { paddingBottom: 8, paddingTop: 4 },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: Colors.border, alignSelf: 'center', marginTop: 10, marginBottom: 4 },
  heroImg: { width: '100%', height: 220 },
  infoSection: { padding: 18, gap: 6, borderBottomWidth: 1, borderBottomColor: Colors.surface },
  productName: { fontSize: 20, fontFamily: Fonts.extraBold, color: Colors.text },
  productDesc: { fontSize: 14, fontFamily: Fonts.regular, color: Colors.textSecondary, lineHeight: 20 },
  productPrice: { fontSize: 18, fontFamily: Fonts.bold, color: Colors.primary, marginTop: 4 },
  section: { paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: Colors.surface },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  sectionTitle: { fontSize: 15, fontFamily: Fonts.bold, color: Colors.text, flex: 1 },
  sectionSub: { fontSize: 12, fontFamily: Fonts.regular, color: Colors.textSecondary },
  requiredBadge: { backgroundColor: Colors.primary + '18', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 },
  requiredText: { fontSize: 11, fontFamily: Fonts.semiBold, color: Colors.primary },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' },
  radioSelected: { borderColor: Colors.primary },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.primary },
  optionName: { flex: 1, fontSize: 14, fontFamily: Fonts.regular, color: Colors.text },
  optionPrice: { fontSize: 12, fontFamily: Fonts.regular, color: Colors.textSecondary, marginTop: 2 },
  addonRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  qtyInline: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1.5, borderColor: Colors.border, borderRadius: 10, paddingHorizontal: 6, paddingVertical: 4 },
  qtyInlineBtn: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: 7 },
  qtyInlineBtnDisabled: { opacity: 0.35 },
  qtyInlineNum: { fontSize: 15, fontFamily: Fonts.bold, color: Colors.text, minWidth: 22, textAlign: 'center' },
  footer: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    padding: 16, borderTopWidth: 1, borderTopColor: Colors.surface,
    backgroundColor: '#fff',
    paddingBottom: Platform.OS === 'ios' ? 32 : 16,
  },
  qtyControl: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: Colors.border, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8 },
  qtyBtn: { width: 26, height: 26, alignItems: 'center', justifyContent: 'center' },
  qtyText: { fontSize: 16, fontFamily: Fonts.bold, color: Colors.text, minWidth: 20, textAlign: 'center' },
  addBtn: { flex: 1, backgroundColor: Colors.primary, borderRadius: 14, paddingVertical: 14, alignItems: 'center', ...Shadow.sm },
  addBtnDisabled: { backgroundColor: Colors.textLight },
  addBtnText: { fontSize: 15, fontFamily: Fonts.bold, color: '#fff' },
  selectHint: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  selectHintText: { fontSize: 13, fontFamily: Fonts.semiBold, color: Colors.primary },
});

/* ─────────────── CARD DO PRODUTO NA LISTA ─────────────── */
function ProductCard({
  product, quantity, onOpen, onRemove,
}: { product: any; quantity: number; onOpen: () => void; onRemove: () => void }) {
  const unavailable = !product.available;
  return (
    <TouchableOpacity
      style={[pc.card, unavailable && pc.cardUnavail]}
      onPress={onOpen}
      activeOpacity={unavailable ? 1 : 0.82}
      disabled={unavailable}
    >
      {/* Imagem */}
      <View style={pc.imgWrap}>
        {product.image ? (
          <Image source={{ uri: product.image }} style={pc.img} contentFit="cover" transition={200} />
        ) : (
          <View style={[pc.img, pc.imgPlaceholder]}>
            <MaterialIcons name="fastfood" size={30} color={Colors.border} />
          </View>
        )}
        {unavailable && (
          <View style={pc.unavailOverlay}>
            <Text style={pc.unavailText}>Indisponível</Text>
          </View>
        )}
      </View>

      {/* Conteúdo */}
      <View style={pc.content}>
        <Text style={pc.name} numberOfLines={2}>{product.name}</Text>
        {product.description ? (
          <Text style={pc.desc} numberOfLines={2}>{product.description}</Text>
        ) : null}

        <View style={pc.footer}>
          {product.price === 0 && product.option_prices?.length > 0 ? (
            <View style={pc.priceCol}>
              <Text style={pc.fromLabel}>A partir de</Text>
              <Text style={[pc.price, unavailable && { color: Colors.textLight }]}>
                R$ {Math.min(...product.option_prices).toFixed(2)}
              </Text>
            </View>
          ) : product.price === 0 ? (
            <Text style={[pc.price, { color: Colors.textSecondary, fontSize: 13 }]}>
              Ver opções
            </Text>
          ) : (
            <Text style={[pc.price, unavailable && { color: Colors.textLight }]}>
              R$ {product.price.toFixed(2)}
            </Text>
          )}

          {!unavailable && (
            quantity > 0 ? (
              <View style={pc.qtyRow}>
                <TouchableOpacity
                  onPress={(e) => { e.stopPropagation?.(); onRemove(); }}
                  style={pc.qtyBtn}
                  activeOpacity={0.8}
                >
                  <MaterialIcons name="remove" size={14} color="#fff" />
                </TouchableOpacity>
                <Text style={pc.qtyText}>{quantity}</Text>
                <TouchableOpacity
                  onPress={(e) => { e.stopPropagation?.(); onOpen(); }}
                  style={pc.qtyBtn}
                  activeOpacity={0.8}
                >
                  <MaterialIcons name="add" size={14} color="#fff" />
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                style={pc.addBtn}
                onPress={(e) => { e.stopPropagation?.(); onOpen(); }}
                activeOpacity={0.85}
              >
                <MaterialIcons name="add" size={17} color="#fff" />
              </TouchableOpacity>
            )
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}

const pc = StyleSheet.create({
  card: {
    flexDirection: 'row',
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    alignItems: 'center',
  },
  cardUnavail: { opacity: 0.6 },
  imgWrap: { position: 'relative' },
  img: { width: 96, height: 96, borderRadius: Radius.md },
  imgPlaceholder: { backgroundColor: Colors.surface, alignItems: 'center', justifyContent: 'center' },
  unavailOverlay: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: Radius.md,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  unavailText: { fontSize: 10, fontFamily: Fonts.bold, color: '#fff', textAlign: 'center' },
  content: { flex: 1, gap: 5, justifyContent: 'space-between', minHeight: 96 },
  name: { fontSize: 15, fontFamily: Fonts.bold, color: Colors.text, lineHeight: 20 },
  desc: { fontSize: 12, fontFamily: Fonts.regular, color: Colors.textSecondary, lineHeight: 17, flex: 1 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  price: { fontSize: 16, fontFamily: Fonts.extraBold, color: Colors.primary },
  priceCol: { gap: 1 },
  fromLabel: { fontSize: 10, fontFamily: Fonts.regular, color: Colors.textSecondary },
  addBtn: {
    width: 34, height: 34, borderRadius: 17,
    backgroundColor: Colors.primary,
    alignItems: 'center', justifyContent: 'center',
    ...Shadow.sm,
  },
  qtyRow: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: Colors.primary, borderRadius: 17,
    paddingHorizontal: 8, paddingVertical: 5,
  },
  qtyBtn: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  qtyText: { fontSize: 13, fontFamily: Fonts.bold, color: '#fff', minWidth: 16, textAlign: 'center' },
});

/* ─────────────── TELA PRINCIPAL ─────────────── */
export default function RestaurantScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { addItem, items, updateQuantity, restaurantId, totalItems, subtotal, setDeliveryFee } = useCart();

  const [restaurant, setRestaurant] = useState<any>(null);
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<string[]>([]);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [favorited, setFavorited] = useState(false);
  const [favLoading, setFavLoading] = useState(false);
  const [modalProduct, setModalProduct] = useState<any>(null);
  const [modalVisible, setModalVisible] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    const [rest, prods] = await Promise.all([
      fetchRestaurantById(id as string),
      fetchProducts(id as string),
    ]);
    setRestaurant(rest);
    if (rest) setDeliveryFee(rest.delivery_fee ?? 0);
    setProducts(prods);
    const cats = [...new Set(prods.map((p: any) => p.category).filter(Boolean))];
    setCategories(cats as string[]);
    setLoading(false);
  }, [id]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!user || !id) return;
    isFavorite(user.id, id as string).then(setFavorited);
  }, [user, id]);

  const handleFavorite = async () => {
    if (!user) { Alert.alert('Faça login', 'Você precisa estar logado para favoritar.'); return; }
    setFavLoading(true);
    const newState = await toggleFavorite(user.id, id as string);
    setFavorited(newState);
    setFavLoading(false);
  };

  const openModal = (product: any) => {
    if (!product.available) return;
    if (!user) {
      Alert.alert('Faça login', 'Você precisa estar logado para adicionar ao carrinho.', [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Entrar', onPress: () => router.push('/login') },
      ]);
      return;
    }
    if (restaurantId && restaurantId !== restaurant?.id) {
      Alert.alert(
        'Iniciar novo carrinho?',
        'Você tem itens de outro restaurante. Deseja substituir?',
        [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Substituir', style: 'destructive', onPress: () => { setModalProduct(product); setModalVisible(true); } },
        ]
      );
      return;
    }
    setModalProduct(product);
    setModalVisible(true);
  };

  const handleAddFromModal = (product: any, qty: number, customizations: string, customKey: string, extraPrice: number) => {
    const finalProduct = {
      ...product,
      price: product.price + extraPrice,
      restaurant_id: restaurant?.id,
      restaurant_name: restaurant?.name,
      customization_key: customKey || undefined,
      customizations: customizations || undefined,
    };
    for (let i = 0; i < qty; i++) addItem(finalProduct);
  };

  const getQuantity = (productId: string) => {
    return items.filter((i) => i.product.id === productId).reduce((s, i) => s + i.quantity, 0);
  };

  const handleRemoveOne = (product: any) => {
    const matching = items.filter((i) => i.product.id === product.id);
    if (matching.length === 0) return;
    const last = matching[matching.length - 1];
    const key = cartKey(last.product.id, last.product.customization_key);
    updateQuantity(key, last.quantity - 1);
  };

  const filteredProducts = activeCategory
    ? products.filter((p) => p.category === activeCategory)
    : products;

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' }}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (!restaurant) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
        <MaterialIcons name="error-outline" size={56} color={Colors.border} />
        <Text style={{ fontSize: 18, fontFamily: Fonts.bold, color: Colors.text }}>Restaurante não encontrado</Text>
        <TouchableOpacity onPress={() => router.back()} style={{ backgroundColor: Colors.primary, borderRadius: Radius.md, paddingHorizontal: 24, paddingVertical: 12 }}>
          <Text style={{ color: '#fff', fontFamily: Fonts.bold }}>Voltar</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={st.container}>
      <ScrollView showsVerticalScrollIndicator={false} stickyHeaderIndices={[2]} contentContainerStyle={{ paddingBottom: totalItems > 0 ? 110 : 20 }}>
        <View>
          <Image source={{ uri: restaurant.image }} style={{ width: W, height: 230 }} contentFit="cover" />
          <LinearGradient colors={['rgba(0,0,0,0.65)', 'transparent']} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 120 }} />
          <View style={[st.topBar, { top: insets.top + 10 }]}>
            <TouchableOpacity onPress={() => router.back()} style={st.iconCircle}>
              <MaterialIcons name="arrow-back" size={22} color="#fff" />
            </TouchableOpacity>
            <TouchableOpacity onPress={handleFavorite} style={[st.iconCircle, favorited && { backgroundColor: 'rgba(255,107,0,0.85)' }]} disabled={favLoading}>
              <MaterialIcons name={favorited ? 'favorite' : 'favorite-border'} size={22} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>

        <View style={st.infoCard}>
          <View style={st.infoHeader}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={st.restName}>{restaurant.name}</Text>
              <Text style={st.restCategory}>{restaurant.category}</Text>
            </View>
            <View style={[st.ratingBox, { backgroundColor: restaurant.is_open ? Colors.success + '18' : Colors.error + '15' }]}>
              <View style={[st.statusDot, { backgroundColor: restaurant.is_open ? Colors.success : Colors.error }]} />
              <Text style={[st.statusText, { color: restaurant.is_open ? Colors.success : Colors.error }]}>
                {restaurant.is_open ? 'Aberto' : 'Fechado'}
              </Text>
            </View>
          </View>
          {restaurant.description ? <Text style={st.restDesc}>{restaurant.description}</Text> : null}
          <View style={st.metaRow}>
            <View style={st.metaChip}><MaterialIcons name="star" size={14} color={Colors.star} /><Text style={st.metaChipText}>{restaurant.rating}</Text></View>
            <View style={st.metaChip}><MaterialIcons name="access-time" size={14} color={Colors.primary} /><Text style={st.metaChipText}>{restaurant.delivery_time} min</Text></View>
            <View style={st.metaChip}><MaterialIcons name="delivery-dining" size={14} color={Colors.primary} /><Text style={[st.metaChipText, restaurant.delivery_fee === 0 && { color: Colors.success }]}>{restaurant.delivery_fee === 0 ? 'Frete grátis' : `R$ ${restaurant.delivery_fee.toFixed(2)}`}</Text></View>
            <View style={st.metaChip}><MaterialIcons name="shopping-bag" size={14} color={Colors.primary} /><Text style={st.metaChipText}>Mín. R$ {restaurant.min_order?.toFixed(2)}</Text></View>
          </View>
        </View>

        <View style={st.stickyHeader}>
          {categories.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 10, paddingVertical: 10 }}>
              <TouchableOpacity style={[st.catChip, !activeCategory && st.catChipActive]} onPress={() => setActiveCategory(null)}>
                <Text style={[st.catChipText, !activeCategory && st.catChipTextActive]}>Todos</Text>
              </TouchableOpacity>
              {categories.map((cat) => (
                <TouchableOpacity key={cat} style={[st.catChip, activeCategory === cat && st.catChipActive]} onPress={() => setActiveCategory(cat === activeCategory ? null : cat)}>
                  <Text style={[st.catChipText, activeCategory === cat && st.catChipTextActive]}>{cat}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          ) : <View style={{ height: 10 }} />}
        </View>

        {filteredProducts.length === 0 ? (
          <View style={st.emptyMenu}>
            <MaterialIcons name="restaurant-menu" size={52} color={Colors.border} />
            <Text style={{ fontSize: 16, fontFamily: Fonts.bold, color: Colors.text }}>Cardápio indisponível</Text>
          </View>
        ) : (
          (() => {
            // Quando "Todos" selecionado → lista plana sem separadores
            // Quando categoria específica → mesmo comportamento (já filtrado)
            if (!activeCategory) {
              return filteredProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  quantity={getQuantity(product.id)}
                  onOpen={() => openModal(product)}
                  onRemove={() => handleRemoveOne(product)}
                />
              ));
            }
            // Categoria selecionada → mostra cabeçalho único
            const groups: { category: string | null; items: any[] }[] = [];
            filteredProducts.forEach((p) => {
              const cat = p.category || null;
              const last = groups[groups.length - 1];
              if (last && last.category === cat) last.items.push(p);
              else groups.push({ category: cat, items: [p] });
            });
            return groups.map((group, gi) => (
              <View key={group.category ?? `g${gi}`}>
                {group.category && (
                  <View style={st.catHeader}>
                    <Text style={st.catHeaderText}>{group.category}</Text>
                  </View>
                )}
                {group.items.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    quantity={getQuantity(product.id)}
                    onOpen={() => openModal(product)}
                    onRemove={() => handleRemoveOne(product)}
                  />
                ))}
              </View>
            ));
          })()
        )}
      </ScrollView>

      {totalItems > 0 && (
        <View style={[st.cartBar, { paddingBottom: insets.bottom + 12 }]}>
          <TouchableOpacity style={st.cartBarBtn} onPress={() => router.push('/cart')} activeOpacity={0.9}>
            <View style={st.cartBarBadge}><Text style={st.cartBarBadgeText}>{totalItems}</Text></View>
            <Text style={st.cartBarText}>Ver carrinho</Text>
            <Text style={st.cartBarTotal}>R$ {subtotal.toFixed(2)}</Text>
          </TouchableOpacity>
        </View>
      )}

      <ProductModal
        product={modalProduct}
        restaurant={restaurant}
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        onAdd={handleAddFromModal}
      />
    </View>
  );
}

const st = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.surface },
  topBar: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' },
  iconCircle: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.42)', alignItems: 'center', justifyContent: 'center' },
  infoCard: { backgroundColor: '#fff', padding: 16, gap: 10 },
  infoHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  restName: { fontSize: 20, fontFamily: Fonts.extraBold, color: Colors.text },
  restCategory: { fontSize: 13, fontFamily: Fonts.regular, color: Colors.textSecondary },
  restDesc: { fontSize: 13, fontFamily: Fonts.regular, color: Colors.textSecondary, lineHeight: 19 },
  ratingBox: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5 },
  statusDot: { width: 7, height: 7, borderRadius: 3.5 },
  statusText: { fontSize: 12, fontFamily: Fonts.bold },
  metaRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  metaChip: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: Colors.surface, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  metaChipText: { fontSize: 12, fontFamily: Fonts.semiBold, color: Colors.text },
  stickyHeader: { backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: Colors.border },
  catChip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, backgroundColor: '#F0F0F0' },
  catChipActive: { backgroundColor: Colors.primary },
  catChipText: { fontSize: 13, fontFamily: Fonts.semiBold, color: Colors.textSecondary },
  catChipTextActive: { color: '#fff' },
  catHeader: { backgroundColor: '#F7F7F7', paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: Colors.border },
  catHeaderText: { fontSize: 13, fontFamily: Fonts.bold, color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5 },
  emptyMenu: { alignItems: 'center', paddingVertical: 60, gap: 12 },
  cartBar: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: 16, paddingTop: 10, backgroundColor: 'transparent' },
  cartBarBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.primary, borderRadius: Radius.lg, paddingVertical: 15, paddingHorizontal: 18, ...Shadow.lg },
  cartBarBadge: { backgroundColor: 'rgba(255,255,255,0.25)', borderRadius: 8, minWidth: 26, height: 26, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, marginRight: 10 },
  cartBarBadgeText: { fontSize: 14, fontFamily: Fonts.black, color: '#fff' },
  cartBarText: { flex: 1, fontSize: 16, fontFamily: Fonts.bold, color: '#fff' },
  cartBarTotal: { fontSize: 16, fontFamily: Fonts.bold, color: '#fff' },
});
