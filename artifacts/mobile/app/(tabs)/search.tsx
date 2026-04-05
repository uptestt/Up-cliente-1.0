import React, { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  FlatList, ActivityIndicator,
} from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Colors, Radius, Shadow, Fonts, Gradient } from '../../constants/theme';
import { LinearGradient } from 'expo-linear-gradient';
import { searchRestaurants, searchProductsWithRestaurants } from '../../services/restaurantService';

type Mode = 'restaurants' | 'products';

export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<Mode>('restaurants');
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  const doSearch = useCallback(async (q: string, m: Mode) => {
    if (!q.trim()) { setResults([]); setSearched(false); return; }
    setLoading(true);
    setSearched(true);
    const data = m === 'restaurants'
      ? await searchRestaurants(q)
      : await searchProductsWithRestaurants(q);
    setResults(data);
    setLoading(false);
  }, []);

  const handleChange = (t: string) => {
    setQuery(t);
    if (!t.trim()) { setResults([]); setSearched(false); }
  };

  const switchMode = (m: Mode) => {
    setMode(m);
    if (query.trim()) doSearch(query, m);
  };

  const renderRestaurant = ({ item }: { item: any }) => (
    <TouchableOpacity style={styles.rCard} activeOpacity={0.88} onPress={() => router.push({ pathname: '/restaurant/[id]', params: { id: item.id } })}>
      <Image source={{ uri: item.image }} style={styles.rImage} contentFit="cover" />
      <View style={styles.rInfo}>
        <Text style={styles.rName} numberOfLines={1}>{item.name}</Text>
        <Text style={styles.rCategory}>{item.category}</Text>
        <View style={styles.rMeta}>
          <MaterialIcons name="star" size={12} color={Colors.star} />
          <Text style={styles.rRating}>{item.rating}</Text>
          <Text style={styles.rSep}>•</Text>
          <MaterialIcons name="access-time" size={12} color={Colors.textLight} />
          <Text style={styles.rTime}>{item.delivery_time} min</Text>
          <Text style={styles.rSep}>•</Text>
          {item.delivery_fee === 0 ? (
            <Text style={[styles.rFee, { color: Colors.success }]}>Frete grátis</Text>
          ) : (
            <Text style={styles.rFee}>R$ {item.delivery_fee.toFixed(2)}</Text>
          )}
        </View>
        {!item.is_open && (
          <View style={styles.closedBadge}>
            <View style={[styles.statusDot, { backgroundColor: Colors.error }]} />
            <Text style={[styles.statusText, { color: Colors.error }]}>Fechado</Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );

  const renderProductRestaurant = ({ item }: { item: any }) => (
    <View style={styles.prodRestCard}>
      <TouchableOpacity
        style={styles.prodRestHeader}
        activeOpacity={0.88}
        onPress={() => router.push({ pathname: '/restaurant/[id]', params: { id: item.id } })}
      >
        <Image source={{ uri: item.logo || item.image }} style={styles.prodRestLogo} contentFit="cover" />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.prodRestName}>{item.name}</Text>
          <Text style={styles.prodRestCategory}>{item.category}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <MaterialIcons name="star" size={11} color={Colors.star} />
            <Text style={styles.prodRestRating}>{item.rating}</Text>
            <Text style={styles.rSep}>•</Text>
            <Text style={styles.prodRestRating}>{item.delivery_time} min</Text>
          </View>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: item.is_open ? Colors.success + '20' : Colors.error + '20' }]}>
          <View style={[styles.statusDot, { backgroundColor: item.is_open ? Colors.success : Colors.error }]} />
          <Text style={[styles.statusText, { color: item.is_open ? Colors.success : Colors.error }]}>
            {item.is_open ? 'Aberto' : 'Fechado'}
          </Text>
        </View>
      </TouchableOpacity>

      <View style={styles.prodRestProducts}>
        <Text style={styles.prodLabel}>Pratos encontrados:</Text>
        {(item.matched_products || []).slice(0, 3).map((p: any) => (
          <TouchableOpacity
            key={p.id}
            style={styles.miniProduct}
            activeOpacity={0.8}
            onPress={() => router.push({ pathname: '/restaurant/[id]', params: { id: item.id } })}
          >
            <Image source={{ uri: p.image }} style={styles.miniProductImg} contentFit="cover" />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.miniProductName} numberOfLines={1}>{p.name}</Text>
              {p.description ? <Text style={styles.miniProductDesc} numberOfLines={1}>{p.description}</Text> : null}
            </View>
            <Text style={styles.miniProductPrice}>R$ {p.price.toFixed(2)}</Text>
          </TouchableOpacity>
        ))}
        {(item.matched_products || []).length > 3 && (
          <Text style={styles.moreProds}>+{item.matched_products.length - 3} mais itens neste restaurante</Text>
        )}
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <LinearGradient colors={Gradient.primary} start={Gradient.start} end={Gradient.end} style={{ paddingTop: insets.top }}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Buscar</Text>
          <View style={styles.searchRow}>
            <MaterialIcons name="search" size={20} color={Colors.textLight} />
            <TextInput
              style={styles.input}
              placeholder={mode === 'restaurants' ? 'Restaurantes, pratos...' : 'Buscar pratos e produtos...'}
              placeholderTextColor={Colors.textLight}
              value={query}
              onChangeText={handleChange}
              onSubmitEditing={() => doSearch(query, mode)}
              returnKeyType="search"
            />
            {query.length > 0 && (
              <TouchableOpacity onPress={() => { setQuery(''); setResults([]); setSearched(false); }} hitSlop={12}>
                <MaterialIcons name="close" size={18} color={Colors.textLight} />
              </TouchableOpacity>
            )}
          </View>
          <View style={styles.modeRow}>
            <TouchableOpacity style={[styles.modeBtn, mode === 'restaurants' && styles.modeBtnActive]} onPress={() => switchMode('restaurants')}>
              <MaterialIcons name="storefront" size={14} color={mode === 'restaurants' ? Colors.primary : 'rgba(255,255,255,0.85)'} />
              <Text style={[styles.modeBtnText, mode === 'restaurants' && styles.modeBtnTextActive]}>Restaurantes</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.modeBtn, mode === 'products' && styles.modeBtnActive]} onPress={() => switchMode('products')}>
              <MaterialIcons name="restaurant-menu" size={14} color={mode === 'products' ? Colors.primary : 'rgba(255,255,255,0.85)'} />
              <Text style={[styles.modeBtnText, mode === 'products' && styles.modeBtnTextActive]}>Pratos</Text>
            </TouchableOpacity>
          </View>
        </View>
      </LinearGradient>

      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Buscando...</Text>
        </View>
      ) : (
        <FlatList
          data={results}
          keyExtractor={(item) => item.id}
          renderItem={mode === 'restaurants' ? renderRestaurant : renderProductRestaurant}
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 100 }}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={searched && results.length > 0 ? (
            <Text style={styles.resultsCount}>
              {results.length} {mode === 'restaurants' ? 'restaurante' : 'estabelecimento'}{results.length !== 1 ? 's' : ''} encontrado{results.length !== 1 ? 's' : ''}
              {mode === 'products' ? ` com "${query}"` : ''}
            </Text>
          ) : null}
          ListEmptyComponent={searched ? (
            <View style={styles.empty}>
              <MaterialIcons name="search-off" size={56} color={Colors.border} />
              <Text style={styles.emptyTitle}>Nenhum resultado</Text>
              <Text style={styles.emptySubtitle}>
                {mode === 'products' ? `Nenhum restaurante tem "${query}"` : 'Tente outro nome ou categoria'}
              </Text>
            </View>
          ) : (
            <View style={styles.empty}>
              <MaterialIcons name={mode === 'products' ? 'restaurant-menu' : 'search'} size={56} color={Colors.border} />
              <Text style={styles.emptyTitle}>{mode === 'products' ? 'Buscar por prato' : 'Buscar'}</Text>
              <Text style={styles.emptySubtitle}>
                {mode === 'products'
                  ? 'Digite o nome de um prato e veja quais restaurantes têm'
                  : 'Digite para buscar restaurantes'}
              </Text>
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.surface },
  header: { paddingHorizontal: 16, paddingBottom: 14, paddingTop: 8, gap: 10 },
  headerTitle: { fontSize: 22, fontFamily: Fonts.extraBold, color: '#fff' },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: Radius.md, paddingHorizontal: 12, height: 46 },
  input: { flex: 1, fontSize: 15, fontFamily: Fonts.regular, color: Colors.text },
  modeRow: { flexDirection: 'row', gap: 8 },
  modeBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.18)' },
  modeBtnActive: { backgroundColor: '#fff' },
  modeBtnText: { fontSize: 13, fontFamily: Fonts.semiBold, color: 'rgba(255,255,255,0.9)' },
  modeBtnTextActive: { color: Colors.primary },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { fontSize: 14, fontFamily: Fonts.regular, color: Colors.textSecondary },
  resultsCount: { fontSize: 13, fontFamily: Fonts.regular, color: Colors.textSecondary, marginBottom: 4 },
  rCard: { flexDirection: 'row', backgroundColor: '#fff', borderRadius: Radius.md, overflow: 'hidden', alignItems: 'center', ...Shadow.sm },
  rImage: { width: 100, height: 100 },
  rInfo: { flex: 1, padding: 12, gap: 3 },
  rName: { fontSize: 15, fontFamily: Fonts.bold, color: Colors.text },
  rCategory: { fontSize: 12, fontFamily: Fonts.regular, color: Colors.textSecondary },
  rMeta: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  rRating: { fontSize: 12, fontFamily: Fonts.semiBold, color: Colors.text },
  rSep: { color: Colors.textLight, fontSize: 10 },
  rTime: { fontSize: 12, fontFamily: Fonts.regular, color: Colors.textSecondary },
  rFee: { fontSize: 12, fontFamily: Fonts.regular, color: Colors.textSecondary },
  closedBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', backgroundColor: Colors.error + '15', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, marginTop: 4 },
  statusBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 11, fontFamily: Fonts.semiBold },
  prodRestCard: { backgroundColor: '#fff', borderRadius: Radius.lg, overflow: 'hidden', ...Shadow.sm },
  prodRestHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderBottomWidth: 1, borderBottomColor: Colors.border },
  prodRestLogo: { width: 52, height: 52, borderRadius: 12 },
  prodRestName: { fontSize: 15, fontFamily: Fonts.bold, color: Colors.text },
  prodRestCategory: { fontSize: 12, fontFamily: Fonts.regular, color: Colors.textSecondary },
  prodRestRating: { fontSize: 11, fontFamily: Fonts.regular, color: Colors.textSecondary },
  prodRestProducts: { padding: 12, gap: 8 },
  prodLabel: { fontSize: 12, fontFamily: Fonts.bold, color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5 },
  miniProduct: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, borderTopWidth: 1, borderTopColor: Colors.border },
  miniProductImg: { width: 48, height: 48, borderRadius: 8 },
  miniProductName: { fontSize: 14, fontFamily: Fonts.semiBold, color: Colors.text },
  miniProductDesc: { fontSize: 12, fontFamily: Fonts.regular, color: Colors.textSecondary },
  miniProductPrice: { fontSize: 14, fontFamily: Fonts.bold, color: Colors.primary },
  moreProds: { fontSize: 12, fontFamily: Fonts.regular, color: Colors.primary, textAlign: 'center', paddingTop: 4 },
  empty: { alignItems: 'center', paddingTop: 60, gap: 12 },
  emptyTitle: { fontSize: 18, fontFamily: Fonts.bold, color: Colors.text },
  emptySubtitle: { fontSize: 14, fontFamily: Fonts.regular, color: Colors.textSecondary, textAlign: 'center', paddingHorizontal: 20 },
});
