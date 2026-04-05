import { supabase } from '../lib/supabase';

const FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600&q=80';
const FALLBACK_PRODUCT_IMAGE = 'https://images.unsplash.com/photo-1547592180-85f173990554?w=400&q=80';

export function normalizeRestaurant(r: any) {
  return {
    id: r.id,
    name: r.name || 'Restaurante',
    image: r.banner_url || r.image || FALLBACK_IMAGE,
    logo: r.logo_url || r.banner_url || r.image || FALLBACK_IMAGE,
    category: r.category || r.cuisine_type || 'Restaurante',
    rating: Number(r.rating) || 4.5,
    delivery_time: r.delivery_time || '25-40',
    delivery_fee: Number(r.delivery_fee) || 4.99,
    min_order: Number(r.min_order) || 20,
    description: r.description || '',
    address: r.address || '',
    is_open: r.is_open ?? true,
    status: r.status || 'active',
    promoted: r.promoted || false,
    order_count: Number(r.order_count) || 0,
  };
}

export function normalizeProduct(p: any) {
  return {
    id: p.id,
    restaurant_id: p.restaurant_id,
    name: p.name || 'Produto',
    description: p.description || '',
    price: Number(p.price) || 0,
    image: p.image_url || p.image || FALLBACK_PRODUCT_IMAGE,
    category: p.category || 'Cardápio',
    available: p.active ?? p.available ?? true,
    option_prices: [] as number[], // preços das opções (preenchido por fetchProducts)
  };
}

export async function fetchRestaurants(): Promise<ReturnType<typeof normalizeRestaurant>[]> {
  try {
    const { data, error } = await supabase
      .from('restaurants')
      .select('*')
      .order('is_open', { ascending: false })
      .order('created_at', { ascending: false });
    if (error || !data) return [];
    return data.map(normalizeRestaurant);
  } catch {
    return [];
  }
}

export async function fetchRestaurantsByCategory(category: string): Promise<ReturnType<typeof normalizeRestaurant>[]> {
  try {
    const { data, error } = await supabase
      .from('restaurants')
      .select('*')
      .ilike('category', `%${category}%`)
      .order('is_open', { ascending: false })
      .order('created_at', { ascending: false });
    if (error || !data) return [];
    return data.map(normalizeRestaurant);
  } catch {
    return [];
  }
}

export async function fetchTopRestaurants(): Promise<ReturnType<typeof normalizeRestaurant>[]> {
  try {
    const { data: orders } = await supabase
      .from('orders')
      .select('restaurant_id')
      .limit(500);
    const counts: Record<string, number> = {};
    (orders || []).forEach((o: any) => {
      if (o.restaurant_id) counts[o.restaurant_id] = (counts[o.restaurant_id] || 0) + 1;
    });
    const topIds = Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([id]) => id);
    if (topIds.length === 0) {
      const { data: fallback } = await supabase.from('restaurants').select('*').limit(10);
      return (fallback || []).map(normalizeRestaurant);
    }
    const { data, error } = await supabase
      .from('restaurants')
      .select('*')
      .in('id', topIds);
    if (error || !data) return [];
    return data
      .map(normalizeRestaurant)
      .sort((a, b) => (counts[b.id] || 0) - (counts[a.id] || 0));
  } catch {
    return [];
  }
}

export async function fetchRestaurantById(id: string) {
  try {
    const { data, error } = await supabase
      .from('restaurants')
      .select('*')
      .eq('id', id)
      .single();
    if (error || !data) return null;
    return normalizeRestaurant(data);
  } catch {
    return null;
  }
}

export async function fetchProductAddons(productId: string) {
  // Tabela real: product_extras
  // Colunas: id, product_id, name, price, type, in_stock, image_url, created_at
  try {
    const { data, error } = await supabase
      .from('product_extras')
      .select('id, name, price, type, in_stock, image_url')
      .eq('product_id', productId)
      .eq('in_stock', true)
      .order('name');
    if (error) { console.warn('[fetchProductAddons] error:', error.message); return { groups: [], addons: [] }; }
    // Separar por type: 'adicional' vs 'opcao' (valores reais do banco)
    const all = data || [];
    const adicionais = all.filter((i: any) => i.type === 'adicional' || !i.type);
    const opcoes     = all.filter((i: any) => i.type === 'opcao');
    const groups = opcoes.length > 0
      ? [{ id: 'opcoes', name: 'Opções', required: false, addon_items: opcoes }]
      : [];
    return { groups, addons: adicionais };
  } catch {
    return { groups: [], addons: [] };
  }
}

export async function fetchProducts(restaurantId: string, categoryFilter?: string | null) {
  try {
    let query = supabase
      .from('products')
      .select('*')
      .eq('restaurant_id', restaurantId)
      .order('created_at', { ascending: false });
    if (categoryFilter) query = query.eq('category', categoryFilter);
    const { data, error } = await query;
    if (error || !data) return [];

    const products = data.map(normalizeProduct);

    // Para produtos com preço 0, busca os preços das opções em lote
    const zeroPriceIds = products.filter((p) => p.price === 0).map((p) => p.id);
    if (zeroPriceIds.length > 0) {
      const { data: extras } = await supabase
        .from('product_extras')
        .select('product_id, price')
        .in('product_id', zeroPriceIds)
        .eq('type', 'opcao')
        .eq('in_stock', true)
        .gt('price', 0);
      if (extras && extras.length > 0) {
        const priceMap: Record<string, number[]> = {};
        for (const e of extras) {
          if (!priceMap[e.product_id]) priceMap[e.product_id] = [];
          priceMap[e.product_id].push(Number(e.price));
        }
        for (const p of products) {
          if (p.price === 0 && priceMap[p.id]) {
            p.option_prices = priceMap[p.id].sort((a, b) => a - b);
          }
        }
      }
    }

    return products;
  } catch {
    return [];
  }
}

export async function fetchStories() {
  try {
    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from('stories')
      .select('id, title, image_url, video_url, media_type, duration_sec, restaurant_id, restaurants(name, banner_url)')
      .gt('expires_at', now)
      .order('expires_at', { ascending: false })
      .limit(12);
    if (error) { console.warn('[fetchStories] error:', error.message); return []; }
    if (!data || data.length === 0) return [];
    return data.map((s: any) => ({
      id: s.id,
      title: s.title || (s.restaurants as any)?.name || 'Story',
      image: s.image_url || (s.restaurants as any)?.banner_url || FALLBACK_IMAGE,
      video_url: s.video_url || null,
      media_type: s.media_type || 'image',
      duration_sec: s.duration_sec || null,
      restaurant_id: s.restaurant_id,
      restaurant_name: (s.restaurants as any)?.name || '',
      restaurant_image: (s.restaurants as any)?.banner_url || s.image_url || FALLBACK_IMAGE,
    }));
  } catch (e: any) {
    console.warn('[fetchStories] exception:', e?.message);
    return [];
  }
}

export async function fetchTopProducts(): Promise<Array<{
  id: string; name: string; image: string; price: number;
  restaurant_id: string; restaurant_name: string; total_sold: number;
}>> {
  try {
    const { data: orderItems } = await supabase
      .from('order_items')
      .select('product_id, product_name, quantity')
      .limit(1000);
    if (!orderItems || orderItems.length === 0) return [];

    const counts: Record<string, { qty: number; name: string }> = {};
    orderItems.forEach((oi: any) => {
      if (!oi.product_id) return;
      if (!counts[oi.product_id]) counts[oi.product_id] = { qty: 0, name: oi.product_name || '' };
      counts[oi.product_id].qty += Number(oi.quantity) || 1;
    });

    const topIds = Object.entries(counts)
      .sort((a, b) => b[1].qty - a[1].qty)
      .slice(0, 12)
      .map(([id]) => id);

    if (topIds.length === 0) return [];

    const { data: products, error } = await supabase
      .from('products')
      .select('id, name, price, image_url, restaurant_id, restaurants(name)')
      .in('id', topIds)
      .eq('active', true);

    if (error || !products) return [];

    return products
      .map((p: any) => ({
        id: p.id,
        name: p.name || 'Produto',
        image: p.image_url || FALLBACK_PRODUCT_IMAGE,
        price: Number(p.price) || 0,
        restaurant_id: p.restaurant_id,
        restaurant_name: (p.restaurants as any)?.name || '',
        total_sold: counts[p.id]?.qty || 0,
      }))
      .sort((a, b) => b.total_sold - a.total_sold);
  } catch {
    return [];
  }
}

export async function fetchFeaturedBanners() {
  try {
    const { data, error } = await supabase
      .from('banners')
      .select('*')
      .eq('active', true)
      .order('created_at', { ascending: false })
      .limit(8);
    if (error || !data || data.length === 0) return [];
    return data.map((b: any) => ({
      id: b.id,
      image: b.image_url || FALLBACK_IMAGE,
      title: b.title || '',
      sub: b.subtitle || b.description || '',
      link: b.restaurant_id || null,
    }));
  } catch {
    return [];
  }
}

export async function searchRestaurants(query: string) {
  if (!query.trim()) return fetchRestaurants();
  try {
    const { data, error } = await supabase
      .from('restaurants')
      .select('*')
      .ilike('name', `%${query}%`)
      .order('created_at', { ascending: false });
    if (error || !data) return [];
    return data.map(normalizeRestaurant);
  } catch {
    return [];
  }
}

export async function searchProductsWithRestaurants(query: string) {
  if (!query.trim()) return [];
  try {
    const { data, error } = await supabase
      .from('products')
      .select('*, restaurants(id, name, banner_url, logo_url, delivery_fee, delivery_time, rating, is_open, category)')
      .ilike('name', `%${query}%`)
      .limit(40);
    if (error || !data || data.length === 0) return [];
    const restaurantMap = new Map<string, any>();
    data.forEach((p: any) => {
      if (p.restaurants && !restaurantMap.has(p.restaurant_id)) {
        restaurantMap.set(p.restaurant_id, {
          ...normalizeRestaurant({ ...p.restaurants, id: p.restaurant_id }),
          matched_products: [],
        });
      }
      if (restaurantMap.has(p.restaurant_id)) {
        restaurantMap.get(p.restaurant_id).matched_products.push(normalizeProduct(p));
      }
    });
    return Array.from(restaurantMap.values());
  } catch {
    return [];
  }
}

export async function fetchFavorites(userId: string) {
  try {
    const { data, error } = await supabase
      .from('favorites')
      .select('restaurant_id, restaurants(*)')
      .eq('user_id', userId);
    if (error || !data) return [];
    return data
      .filter((f: any) => f.restaurants)
      .map((f: any) => ({
        ...normalizeRestaurant({ ...f.restaurants, id: f.restaurant_id }),
      }));
  } catch {
    return [];
  }
}

export async function toggleFavorite(userId: string, restaurantId: string): Promise<boolean> {
  try {
    const { data: existing } = await supabase
      .from('favorites')
      .select('id')
      .eq('user_id', userId)
      .eq('restaurant_id', restaurantId)
      .maybeSingle();
    if (existing) {
      await supabase.from('favorites').delete().eq('id', existing.id);
      return false;
    }
    await supabase.from('favorites').insert({ user_id: userId, restaurant_id: restaurantId });
    return true;
  } catch {
    return false;
  }
}

export async function isFavorite(userId: string, restaurantId: string): Promise<boolean> {
  try {
    const { data } = await supabase
      .from('favorites')
      .select('id')
      .eq('user_id', userId)
      .eq('restaurant_id', restaurantId)
      .maybeSingle();
    return !!data;
  } catch {
    return false;
  }
}
