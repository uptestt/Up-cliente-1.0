import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View, Text, ScrollView, StyleSheet, TouchableOpacity,
  Dimensions, ActivityIndicator, Modal, Animated, Platform,
} from 'react-native';
import { VideoView, useVideoPlayer } from 'expo-video';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Radius, Shadow, Fonts, Gradient } from '../../constants/theme';
import {
  fetchRestaurants, fetchStories, fetchTopRestaurants,
  fetchRestaurantsByCategory, fetchFeaturedBanners, fetchTopProducts,
} from '../../services/restaurantService';
import { fetchUserProfile } from '../../services/profileService';
import { useCart } from '../../hooks/useCart';
import { useAuth } from '../../hooks/useAuth';

const { width: SCREEN_W } = Dimensions.get('window');

const CATEGORIES = [
  { id: 'all',       name: 'Todos',       icon: 'apps',              color: Colors.primary, filter: '' },
  { id: 'rest',      name: 'Restaurantes',icon: 'restaurant',        color: '#E57C3E', filter: 'restaurante' },
  { id: 'sushi',     name: 'Sushi',       icon: 'set-meal',          color: '#E8685A', filter: 'japonesa' },
  { id: 'churrasco', name: 'Churrasco',   icon: 'outdoor-grill',     color: '#B85C3A', filter: 'churrascaria' },
  { id: 'acai',      name: 'Açaí',        icon: 'local-drink',       color: '#6B3FA0', filter: 'açaí' },
  { id: 'farm',      name: 'Farmácias',   icon: 'local-pharmacy',    color: '#3E9E6E', filter: 'farmácia' },
  { id: 'padaria',   name: 'Padarias',    icon: 'bakery-dining',     color: '#D4900E', filter: 'padaria' },
  { id: 'mercado',   name: 'Mercados',    icon: 'shopping-basket',   color: '#2E8B57', filter: 'mercado' },
  { id: 'cafe',      name: 'Cafeteria',   icon: 'coffee',            color: '#7B5935', filter: 'café' },
  { id: 'pets',      name: 'Pet Shop',    icon: 'pets',              color: '#4A90D9', filter: 'pet' },
];

function StoriesRow({ stories, onOpen }: { stories: any[]; onOpen: (idx: number) => void }) {
  if (!stories || stories.length === 0) return null;
  return (
    <View style={{ marginBottom: 16, marginTop: 8 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 14, paddingVertical: 4 }}>
        {stories.map((s, i) => (
          <TouchableOpacity key={s.id} style={storySt.wrap} activeOpacity={0.85} onPress={() => onOpen(i)}>
            <View style={storySt.ring}>
              <Image source={{ uri: s.restaurant_image || s.image }} style={storySt.img} contentFit="cover" transition={200} />
              {s.media_type === 'video' && (
                <View style={storySt.videoPin}>
                  <MaterialIcons name="play-arrow" size={11} color="#fff" />
                </View>
              )}
            </View>
            <Text style={storySt.name} numberOfLines={1}>{s.restaurant_name || s.title}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

const storySt = StyleSheet.create({
  wrap: { alignItems: 'center', width: 70 },
  ring: {
    width: 66, height: 66, borderRadius: 33,
    overflow: 'hidden',
    borderWidth: 2.5, borderColor: Colors.primary,
    shadowColor: Colors.primary, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 4, elevation: 3,
  },
  img: { width: '100%', height: '100%' },
  name: { fontSize: 10, fontFamily: Fonts.semiBold, color: Colors.text, marginTop: 4, textAlign: 'center', maxWidth: 68 },
  videoPin: {
    position: 'absolute', bottom: 2, right: 2,
    width: 18, height: 18, borderRadius: 9,
    backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center',
  },
});

// ── Sub-componente de vídeo (expo-video usa hook, precisa de componente próprio) ──
function VideoStory({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
    p.play();
  });

  if (Platform.OS === 'web') {
    return (
      <video
        src={uri}
        autoPlay
        playsInline
        loop={false}
        style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', objectFit: 'cover' } as any}
      />
    );
  }

  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      contentFit="cover"
      nativeControls={false}
    />
  );
}

// ── Story Viewer ────────────────────────────────────────────

function storyDuration(story: any): number {
  if (story?.media_type === 'video') return (story.duration_sec || 30) * 1000;
  return 5000;
}

function StoryViewer({
  stories, startIdx, onClose, onRestaurantPress,
}: {
  stories: any[];
  startIdx: number;
  onClose: () => void;
  onRestaurantPress: (id: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const [idx, setIdx] = useState(startIdx);
  const progressAnim = useRef(new Animated.Value(0)).current;
  const n = stories.length;
  const barW = (SCREEN_W - 20 - Math.max(n - 1, 0) * 4) / Math.max(n, 1);

  const story = stories[idx];
  const isVideo = story?.media_type === 'video' && !!story?.video_url;

  useEffect(() => {
    progressAnim.setValue(0);
    const dur = storyDuration(story);
    const anim = Animated.timing(progressAnim, {
      toValue: 1, duration: dur, useNativeDriver: false,
    });
    anim.start(({ finished }) => {
      if (!finished) return;
      if (idx < stories.length - 1) setIdx((p) => p + 1);
      else onClose();
    });
    return () => anim.stop();
  }, [idx]);

  if (!story) return null;

  const goNext = () => {
    if (idx < stories.length - 1) setIdx((p) => p + 1);
    else onClose();
  };
  const goPrev = () => setIdx((p) => Math.max(0, p - 1));

  return (
    <Modal visible statusBarTranslucent animationType="fade">
      <View style={svSt.root}>
        {/* Mídia: vídeo ou imagem */}
        {isVideo ? (
          <VideoStory uri={story.video_url} />
        ) : (
          <Image source={{ uri: story.image }} style={StyleSheet.absoluteFill} contentFit="cover" />
        )}

        <LinearGradient
          colors={['rgba(0,0,0,0.65)', 'transparent', 'rgba(0,0,0,0.55)']}
          locations={[0, 0.35, 1]}
          style={StyleSheet.absoluteFill}
        />

        {/* Tap left/right */}
        <View style={[StyleSheet.absoluteFill, svSt.tapZones]}>
          <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={goPrev} />
          <TouchableOpacity style={{ flex: 2 }} activeOpacity={1} onPress={goNext} />
        </View>

        {/* Top: progress bars + header */}
        <View style={[svSt.topArea, { top: (insets.top || 0) + 8 }]}>
          <View style={svSt.progressRow}>
            {stories.map((_, i) => (
              <View key={i} style={[svSt.progressBg, { width: barW }]}>
                <Animated.View style={[svSt.progressFill, {
                  width: i < idx
                    ? barW
                    : i === idx
                      ? progressAnim.interpolate({ inputRange: [0, 1], outputRange: [0, barW] })
                      : 0,
                }]} />
              </View>
            ))}
          </View>
          <View style={svSt.stHeader}>
            <View style={svSt.stRestaurantRow}>
              <View style={svSt.stAvatarRing}>
                <Image source={{ uri: story.restaurant_image || story.image }} style={svSt.stAvatar} contentFit="cover" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={svSt.stRestaurantName} numberOfLines={1}>
                  {story.restaurant_name || story.title}
                </Text>
                {isVideo && (
                  <View style={svSt.videoTag}>
                    <MaterialIcons name="videocam" size={10} color="#fff" />
                    <Text style={svSt.videoTagText}>Vídeo</Text>
                  </View>
                )}
              </View>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={14}>
              <MaterialIcons name="close" size={26} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Footer: ver restaurante */}
        {story.restaurant_id ? (
          <TouchableOpacity
            style={[svSt.viewBtn, { bottom: (insets.bottom || 0) + 24 }]}
            onPress={() => { onClose(); onRestaurantPress(story.restaurant_id); }}
            activeOpacity={0.85}
          >
            <MaterialIcons name="storefront" size={16} color="#fff" />
            <Text style={svSt.viewBtnText}>Ver restaurante</Text>
            <MaterialIcons name="arrow-forward" size={16} color="#fff" />
          </TouchableOpacity>
        ) : null}
      </View>
    </Modal>
  );
}

const svSt = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  tapZones: { flexDirection: 'row' },
  topArea: { position: 'absolute', left: 10, right: 10, gap: 10, zIndex: 10 },
  progressRow: { flexDirection: 'row', gap: 4 },
  progressBg: { height: 3, backgroundColor: 'rgba(255,255,255,0.35)', borderRadius: 2, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: '#fff', borderRadius: 2 },
  stHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stRestaurantRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  stAvatarRing: { width: 38, height: 38, borderRadius: 19, borderWidth: 2, borderColor: '#fff', overflow: 'hidden' },
  stAvatar: { width: '100%', height: '100%' },
  stRestaurantName: { fontSize: 14, fontFamily: Fonts.bold, color: '#fff' },
  videoTag: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 1 },
  videoTagText: { fontSize: 10, fontFamily: Fonts.regular, color: 'rgba(255,255,255,0.85)' },
  viewBtn: {
    position: 'absolute', alignSelf: 'center',
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: 'rgba(255,255,255,0.2)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.45)',
    borderRadius: 30, paddingHorizontal: 22, paddingVertical: 12, zIndex: 10,
  },
  viewBtnText: { fontSize: 15, fontFamily: Fonts.bold, color: '#fff' },
});

function CategoriesRow({ active, onSelect }: { active: string; onSelect: (id: string, filter: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 8, paddingVertical: 8 }}>
      {CATEGORIES.map((cat) => {
        const isActive = active === cat.id;
        return (
          <TouchableOpacity
            key={cat.id}
            style={[catSt.pill, isActive && { backgroundColor: Colors.primary, borderColor: Colors.primary }]}
            onPress={() => onSelect(cat.id, cat.filter)}
            activeOpacity={0.8}
          >
            <MaterialIcons name={cat.icon as any} size={15} color={isActive ? '#fff' : cat.color} />
            <Text style={[catSt.pillText, isActive && { color: '#fff' }]}>{cat.name}</Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const catSt = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, backgroundColor: '#F2F2F2', borderWidth: 1, borderColor: Colors.border },
  pillText: { fontSize: 13, fontFamily: Fonts.semiBold, color: Colors.text },
});

function BannerCarousel({ items }: { items: any[] }) {
  const router = useRouter();
  const scrollRef = useRef<any>(null);
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    if (items.length <= 1) return;
    const interval = setInterval(() => {
      const next = (current + 1) % items.length;
      setCurrent(next);
      scrollRef.current?.scrollTo({ x: next * (SCREEN_W - 32), animated: true });
    }, 3500);
    return () => clearInterval(interval);
  }, [current, items.length]);

  if (!items || items.length === 0) return null;

  return (
    <View style={{ marginHorizontal: 16, marginBottom: 16 }}>
      <ScrollView
        ref={scrollRef} horizontal pagingEnabled showsHorizontalScrollIndicator={false}
        style={{ borderRadius: Radius.lg, overflow: 'hidden' }}
        onMomentumScrollEnd={(e) => setCurrent(Math.round(e.nativeEvent.contentOffset.x / (SCREEN_W - 32)))}
      >
        {items.map((b) => (
          <TouchableOpacity key={b.id} activeOpacity={0.95} style={{ width: SCREEN_W - 32 }} onPress={() => b.link && router.push({ pathname: '/restaurant/[id]', params: { id: b.link } })}>
            <Image source={{ uri: b.image }} style={{ width: SCREEN_W - 32, height: 150 }} contentFit="cover" />
            {(b.title || b.sub) ? (
              <LinearGradient colors={['transparent', 'rgba(0,0,0,0.72)']} style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: 14 }}>
                {b.title ? <Text style={{ color: '#fff', fontFamily: Fonts.bold, fontSize: 15 }}>{b.title}</Text> : null}
                {b.sub ? <Text style={{ color: 'rgba(255,255,255,0.85)', fontFamily: Fonts.regular, fontSize: 12, marginTop: 2 }}>{b.sub}</Text> : null}
              </LinearGradient>
            ) : null}
          </TouchableOpacity>
        ))}
      </ScrollView>
      {items.length > 1 && (
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 5, marginTop: 8 }}>
          {items.map((_, i) => (
            <View key={i} style={{ width: i === current ? 20 : 6, height: 6, borderRadius: 3, backgroundColor: i === current ? Colors.primary : Colors.border }} />
          ))}
        </View>
      )}
    </View>
  );
}


function RestaurantCard({ restaurant }: { restaurant: any }) {
  const router = useRouter();
  return (
    <TouchableOpacity style={rcSt.card} activeOpacity={0.88} onPress={() => router.push({ pathname: '/restaurant/[id]', params: { id: restaurant.id } })}>
      <View>
        <Image source={{ uri: restaurant.image }} style={rcSt.image} contentFit="cover" transition={200} />
        {!restaurant.is_open && (
          <View style={rcSt.closedOverlay}><Text style={rcSt.closedText}>Fechado</Text></View>
        )}
        {restaurant.promoted && (
          <View style={rcSt.promoBadge}><Text style={rcSt.promoText}>Destaque</Text></View>
        )}
      </View>
      <View style={rcSt.info}>
        <View style={rcSt.nameRow}>
          <Text style={rcSt.name} numberOfLines={1}>{restaurant.name}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <MaterialIcons name="star" size={12} color={Colors.star} />
            <Text style={rcSt.rating}>{restaurant.rating}</Text>
          </View>
        </View>
        <Text style={rcSt.category}>{restaurant.category}</Text>
        <View style={rcSt.meta}>
          <MaterialIcons name="access-time" size={12} color={Colors.textLight} />
          <Text style={rcSt.time}>{restaurant.delivery_time} min</Text>
          <View style={rcSt.sep} />
          {restaurant.delivery_fee === 0 ? (
            <Text style={[rcSt.fee, { color: Colors.success }]}>Frete grátis</Text>
          ) : (
            <Text style={rcSt.fee}>Entrega R$ {restaurant.delivery_fee.toFixed(2)}</Text>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}

const rcSt = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: Radius.lg, overflow: 'hidden', ...Shadow.sm },
  image: { width: '100%', height: 140 },
  closedOverlay: { position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' },
  closedText: { color: '#fff', fontFamily: Fonts.bold, fontSize: 18 },
  promoBadge: { position: 'absolute', top: 10, left: 10, backgroundColor: Colors.primary, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  promoText: { color: '#fff', fontFamily: Fonts.bold, fontSize: 10 },
  info: { padding: 12, gap: 4 },
  nameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  name: { flex: 1, fontSize: 15, fontFamily: Fonts.bold, color: Colors.text, marginRight: 8 },
  rating: { fontSize: 13, fontFamily: Fonts.semiBold, color: Colors.text },
  category: { fontSize: 12, fontFamily: Fonts.regular, color: Colors.textSecondary },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  time: { fontSize: 12, fontFamily: Fonts.regular, color: Colors.textSecondary },
  sep: { width: 3, height: 3, borderRadius: 1.5, backgroundColor: Colors.textLight },
  fee: { fontSize: 12, fontFamily: Fonts.regular, color: Colors.textSecondary },
});

const secSt = StyleSheet.create({
  title: { fontSize: 18, fontFamily: Fonts.extraBold, color: Colors.text },
});

function FeaturedRow({ restaurants }: { restaurants: any[] }) {
  const router = useRouter();
  if (!restaurants || restaurants.length === 0) return null;
  const featured = restaurants.slice(0, 6);
  return (
    <View style={{ marginBottom: 16 }}>
      <Text style={[secSt.title, { paddingHorizontal: 16, marginBottom: 12 }]}>Em Destaque</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}>
        {featured.map((r) => (
          <TouchableOpacity key={r.id} style={featSt.card} activeOpacity={0.88}
            onPress={() => router.push({ pathname: '/restaurant/[id]', params: { id: r.id } })}>
            <Image source={{ uri: r.image }} style={featSt.img} contentFit="cover" transition={200} />
            {!r.is_open && (
              <View style={featSt.closed}><Text style={featSt.closedTxt}>Fechado</Text></View>
            )}
            <View style={featSt.info}>
              <Text style={featSt.name} numberOfLines={1}>{r.name}</Text>
              <Text style={featSt.cat} numberOfLines={1}>{r.category}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                <MaterialIcons name="access-time" size={11} color={Colors.textLight} />
                <Text style={featSt.meta}>{r.delivery_time} min</Text>
              </View>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

const featSt = StyleSheet.create({
  card: { width: 160, borderRadius: Radius.lg, overflow: 'hidden', backgroundColor: '#fff', ...Shadow.sm },
  img: { width: '100%', height: 100 },
  closed: { position: 'absolute', top: 0, left: 0, right: 0, height: 100, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  closedTxt: { color: '#fff', fontFamily: Fonts.bold, fontSize: 13 },
  info: { padding: 8, gap: 2 },
  name: { fontSize: 13, fontFamily: Fonts.bold, color: Colors.text },
  cat: { fontSize: 11, fontFamily: Fonts.regular, color: Colors.textSecondary },
  meta: { fontSize: 11, fontFamily: Fonts.regular, color: Colors.textSecondary },
});

function TopLojasRow({ restaurants }: { restaurants: any[] }) {
  const router = useRouter();
  if (!restaurants || restaurants.length === 0) return null;
  return (
    <View style={{ marginTop: 8, marginBottom: 16 }}>
      <Text style={[secSt.title, { paddingHorizontal: 16, marginBottom: 12 }]}>Top Lojas</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 14 }}>
        {restaurants.map((r) => (
          <TouchableOpacity key={r.id} style={topSt.wrap} activeOpacity={0.85}
            onPress={() => router.push({ pathname: '/restaurant/[id]', params: { id: r.id } })}>
            <View style={topSt.ring}>
              <Image source={{ uri: r.logo }} style={topSt.logo} contentFit="cover" />
              {!r.is_open && <View style={topSt.closedDot} />}
            </View>
            <Text style={topSt.name} numberOfLines={1}>{r.name}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

const topSt = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 5, width: 76 },
  ring: { width: 66, height: 66, borderRadius: 33, overflow: 'hidden', borderWidth: 2, borderColor: Colors.primary, backgroundColor: '#fff', ...Shadow.sm },
  logo: { width: '100%', height: '100%' },
  closedDot: { position: 'absolute', top: 3, right: 3, width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.error, borderWidth: 1, borderColor: '#fff' },
  name: { fontSize: 11, fontFamily: Fonts.semiBold, color: Colors.text, textAlign: 'center' },
});

function TopProductsRow({ products }: { products: any[] }) {
  const router = useRouter();
  if (!products || products.length === 0) return null;
  return (
    <View style={{ marginBottom: 16 }}>
      <Text style={[secSt.title, { paddingHorizontal: 16, marginBottom: 12 }]}>Em Destaque</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}>
        {products.map((p) => (
          <TouchableOpacity
            key={p.id}
            style={tpSt.card}
            activeOpacity={0.88}
            onPress={() => router.push({ pathname: '/restaurant/[id]', params: { id: p.restaurant_id } })}
          >
            <Image source={{ uri: p.image }} style={tpSt.img} contentFit="cover" transition={200} />
            <View style={tpSt.info}>
              <Text style={tpSt.name} numberOfLines={2}>{p.name}</Text>
              <Text style={tpSt.rest} numberOfLines={1}>{p.restaurant_name}</Text>
              <Text style={tpSt.price}>R$ {p.price.toFixed(2)}</Text>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

const tpSt = StyleSheet.create({
  card: { width: 140, borderRadius: Radius.lg, overflow: 'hidden', backgroundColor: '#fff', ...Shadow.sm },
  img: { width: '100%', height: 90 },
  info: { padding: 8, gap: 3 },
  name: { fontSize: 12, fontFamily: Fonts.bold, color: Colors.text, lineHeight: 16 },
  rest: { fontSize: 10, fontFamily: Fonts.regular, color: Colors.textSecondary },
  price: { fontSize: 13, fontFamily: Fonts.extraBold, color: Colors.primary, marginTop: 2 },
});

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useAuth();
  const { totalItems } = useCart();

  const [restaurants, setRestaurants] = useState<any[]>([]);
  const [topRestaurants, setTopRestaurants] = useState<any[]>([]);
  const [topProducts, setTopProducts] = useState<any[]>([]);
  const [stories, setStories] = useState<any[]>([]);
  const [banners, setBanners] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState('all');
  const [locationLabel, setLocationLabel] = useState('');
  const [activeStoryIdx, setActiveStoryIdx] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [rests, tops, strs, bans, prods] = await Promise.all([
      fetchRestaurants(),
      fetchTopRestaurants(),
      fetchStories(),
      fetchFeaturedBanners(),
      fetchTopProducts(),
    ]);
    setRestaurants(rests);
    setTopRestaurants(tops);
    setStories(strs);
    setBanners(bans);
    setTopProducts(prods);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!user) return;
    fetchUserProfile(user.id).then((profile) => {
      if (!profile) return;
      const parts = [profile.address, profile.city].filter(Boolean);
      if (parts.length > 0) {
        const streetShort = (profile.address || '').split(',')[0]?.trim() || '';
        const city = profile.city || '';
        if (streetShort || city) setLocationLabel([streetShort, city].filter(Boolean).join(', '));
      }
    });
  }, [user]);

  const handleCategorySelect = useCallback(async (id: string, filter: string) => {
    setActiveCategory(id);
    setLoading(true);
    const rests = filter ? await fetchRestaurantsByCategory(filter) : await fetchRestaurants();
    setRestaurants(rests);
    setLoading(false);
  }, []);

  const greeting = user?.user_metadata?.name?.split(' ')[0] || 'Olá';

  return (
    <View style={{ flex: 1, backgroundColor: Colors.surface }}>
      {activeStoryIdx !== null && (
        <StoryViewer
          stories={stories}
          startIdx={activeStoryIdx}
          onClose={() => setActiveStoryIdx(null)}
          onRestaurantPress={(id) => router.push({ pathname: '/restaurant/[id]', params: { id } })}
        />
      )}
      <LinearGradient colors={Gradient.primary} start={Gradient.start} end={Gradient.end} style={{ paddingTop: insets.top }}>
        <View style={styles.header}>
          {locationLabel ? (
            <View style={styles.locationRow}>
              <MaterialIcons name="location-on" size={14} color="rgba(255,255,255,0.9)" />
              <Text style={styles.locationText} numberOfLines={1}>{locationLabel}</Text>
              <MaterialIcons name="keyboard-arrow-down" size={16} color="rgba(255,255,255,0.8)" />
            </View>
          ) : null}
          <View style={styles.headerTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.greeting}>Olá, {greeting}! 👋</Text>
              <Text style={styles.tagline}>O que você quer pedir hoje?</Text>
            </View>
            <TouchableOpacity style={styles.cartBtn} onPress={() => router.push('/cart')}>
              <MaterialIcons name="shopping-cart" size={24} color="#fff" />
              {totalItems > 0 && (
                <View style={styles.cartBadge}>
                  <Text style={styles.cartBadgeText}>{totalItems}</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
          <TouchableOpacity style={styles.searchBar} onPress={() => router.push('/(tabs)/search')} activeOpacity={0.85}>
            <MaterialIcons name="search" size={20} color={Colors.textLight} />
            <Text style={styles.searchText}>Buscar restaurantes e pratos...</Text>
          </TouchableOpacity>
        </View>
      </LinearGradient>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 100 }}>
        {/* Categorias */}
        <CategoriesRow active={activeCategory} onSelect={handleCategorySelect} />

        {/* Banners */}
        <BannerCarousel items={banners} />

        {/* Stories dos restaurantes — circular, horizontal */}
        <StoriesRow stories={stories} onOpen={setActiveStoryIdx} />

        {/* Em Destaque — produtos mais pedidos */}
        <TopProductsRow products={topProducts} />

        {/* Lojas abertas + Top Lojas + Fechadas */}
        {(() => {
          const seen = new Set<string>();
          const deduped = restaurants.filter((r: any) => {
            if (seen.has(r.id)) return false;
            seen.add(r.id);
            return true;
          });
          const openList   = deduped.filter((r: any) => r.is_open);
          const closedList = deduped.filter((r: any) => !r.is_open);
          const catLabel   = activeCategory !== 'all'
            ? CATEGORIES.find(c => c.id === activeCategory)?.name || 'Lojas'
            : 'Mais lojas';

          return (
            <>
              {/* Cabeçalho de seção */}
              {deduped.length > 0 && (
                <View style={{ paddingHorizontal: 16, marginBottom: 12 }}>
                  <View style={styles.sectionHeader}>
                    <Text style={secSt.title}>{catLabel}</Text>
                    {activeCategory !== 'all' && (
                      <TouchableOpacity onPress={() => handleCategorySelect('all', '')} style={styles.clearFilter}>
                        <MaterialIcons name="close" size={13} color={Colors.primary} />
                        <Text style={{ fontSize: 12, fontFamily: Fonts.semiBold, color: Colors.primary }}>Limpar</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              )}

              {loading ? (
                <ActivityIndicator size="large" color={Colors.primary} style={{ marginVertical: 32 }} />
              ) : restaurants.length === 0 ? (
                <View style={styles.emptyWrap}>
                  <MaterialIcons name="storefront" size={52} color={Colors.border} />
                  <Text style={styles.emptyTitle}>
                    {activeCategory !== 'all' ? 'Nenhuma loja nesta categoria' : 'Nenhuma loja cadastrada ainda'}
                  </Text>
                  {activeCategory !== 'all' && (
                    <TouchableOpacity onPress={() => handleCategorySelect('all', '')} style={{ marginTop: 4 }}>
                      <Text style={{ color: Colors.primary, fontFamily: Fonts.semiBold }}>Ver todas</Text>
                    </TouchableOpacity>
                  )}
                </View>
              ) : (
                <>
                  {/* Lojas ABERTAS */}
                  {openList.length > 0 && (
                    <View style={{ paddingHorizontal: 16, gap: 14, marginBottom: 8 }}>
                      {openList.map((r: any) => <RestaurantCard key={r.id} restaurant={r} />)}
                    </View>
                  )}

                  {/* Top Lojas — entre abertas e fechadas */}
                  <TopLojasRow restaurants={topRestaurants} />

                  {/* Lojas FECHADAS */}
                  {closedList.length > 0 && (
                    <View style={{ paddingHorizontal: 16, marginBottom: 8 }}>
                      <View style={styles.closedHeader}>
                        <View style={styles.closedDivider} />
                        <Text style={styles.closedLabel}>Fechados agora</Text>
                        <View style={styles.closedDivider} />
                      </View>
                      <View style={{ gap: 14 }}>
                        {closedList.map((r: any) => <RestaurantCard key={r.id} restaurant={r} />)}
                      </View>
                    </View>
                  )}
                </>
              )}
            </>
          );
        })()}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingBottom: 14, gap: 8 },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  locationText: { fontSize: 12, fontFamily: Fonts.semiBold, color: 'rgba(255,255,255,0.9)', flex: 1 },
  headerTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  greeting: { fontSize: 18, fontFamily: Fonts.extraBold, color: '#fff' },
  tagline: { fontSize: 12, fontFamily: Fonts.regular, color: 'rgba(255,255,255,0.85)', marginTop: 1 },
  cartBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  cartBadge: { position: 'absolute', top: 5, right: 5, backgroundColor: '#fff', borderRadius: 9, minWidth: 17, height: 17, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  cartBadgeText: { fontSize: 10, fontFamily: Fonts.black, color: Colors.primary },
  searchBar: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: Radius.md, paddingHorizontal: 14, height: 46, ...Shadow.sm },
  searchText: { flex: 1, fontSize: 14, fontFamily: Fonts.regular, color: Colors.textLight },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  clearFilter: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: Colors.primary + '15', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  emptyWrap:     { alignItems: 'center', paddingVertical: 40, gap: 10 },
  emptyTitle:    { fontSize: 15, fontFamily: Fonts.regular, color: Colors.textSecondary, textAlign: 'center', paddingHorizontal: 20 },
  closedHeader:  { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 16 },
  closedDivider: { flex: 1, height: 1, backgroundColor: Colors.border },
  closedLabel:   { fontSize: 12, fontFamily: Fonts.semiBold, color: Colors.textLight, textTransform: 'uppercase', letterSpacing: 0.5 },
});
