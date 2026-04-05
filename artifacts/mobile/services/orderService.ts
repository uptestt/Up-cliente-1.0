import { supabase } from '../lib/supabase';

export interface OrderItem {
  product_id: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  total_price: number;
}

export interface CreateOrderPayload {
  user_id: string;
  restaurant_id: string;
  restaurant_name: string;
  items: OrderItem[];
  subtotal: number;
  delivery_fee: number;
  total: number;
  delivery_address: string;
  payment_method: string;
}

export interface DriverReview {
  order_id: string;
  client_id: string;
  rating: number;
  comment?: string;
  driver_id?: string;
}

export async function createOrder(payload: CreateOrderPayload): Promise<any> {
  const body: Record<string, any> = {
    client_id:        payload.user_id,
    restaurant_id:    payload.restaurant_id,
    delivery_fee:     payload.delivery_fee,
    total:            payload.total,
    delivery_address: payload.delivery_address,
    payment_method:   payload.payment_method,
    status:           'pending',
    estimated_minutes: 30,
  };

  const { data, error } = await supabase
    .from('orders')
    .insert(body)
    .select()
    .single();

  if (error || !data) {
    const msg  = error?.message  || 'Erro ao criar pedido';
    const hint = error?.hint     ? `\nDica: ${error.hint}` : '';
    const det  = error?.details  ? `\n${error.details}`    : '';
    console.error('[orderService] insert error:', JSON.stringify(error));
    throw new Error(`${msg}${hint}${det}`);
  }

  const orderItems = payload.items.map((item) => ({
    order_id:   data.id,
    product_id: item.product_id,
    quantity:   item.quantity,
    price:      item.unit_price,
  }));

  const { error: itemsErr } = await supabase.from('order_items').insert(orderItems);
  if (itemsErr) console.warn('[orderService] order_items error:', JSON.stringify(itemsErr));

  return data;
}

export async function fetchUserOrders(userId: string) {
  const selectQuery = `
    id, status, total, delivery_fee,
    delivery_address, payment_method, created_at,
    restaurant_id, driver_id, estimated_minutes,
    order_items ( id, quantity, price, product_id, products ( name ) ),
    restaurants ( name, banner_url, phone )
  `;

  const { data, error } = await supabase
    .from('orders')
    .select(selectQuery)
    .eq('client_id', userId)
    .order('created_at', { ascending: false });

  if (error || !data) return [];

  return data.map((o: any) => ({
    id:               o.id,
    status:           o.status || 'pending',
    total:            Number(o.total) || 0,
    subtotal:         Number(o.total) - Number(o.delivery_fee || 0),
    delivery_fee:     Number(o.delivery_fee) || 0,
    delivery_address: o.delivery_address || '',
    payment_method:   o.payment_method || '',
    created_at:       o.created_at,
    restaurant_id:    o.restaurant_id,
    driver_id:        o.driver_id || null,
    estimated_minutes: o.estimated_minutes || 30,
    restaurant_name:  o.restaurants?.name || 'Restaurante',
    restaurant_logo:  o.restaurants?.banner_url || null,
    restaurant_phone: o.restaurants?.phone || null,
    order_items: (o.order_items || []).map((i: any) => ({
      product_name: i.products?.name || 'Item',
      quantity:     i.quantity,
      unit_price:   Number(i.price) || 0,
    })),
  }));
}

export async function submitDriverReview(review: DriverReview): Promise<boolean> {
  try {
    const { error } = await supabase.from('reviews').insert({
      order_id:   review.order_id,
      client_id:  review.client_id,
      driver_id:  review.driver_id || null,
      rating:     review.rating,
      comment:    review.comment || null,
      type:       'driver',
      created_at: new Date().toISOString(),
    });
    if (error) {
      await supabase.from('order_reviews').insert({
        order_id:       review.order_id,
        user_id:        review.client_id,
        driver_rating:  review.rating,
        driver_comment: review.comment || null,
        created_at:     new Date().toISOString(),
      });
    }
    return true;
  } catch { return false; }
}

export async function hasReviewedOrder(orderId: string): Promise<boolean> {
  try {
    const { data } = await supabase.from('reviews').select('id').eq('order_id', orderId).eq('type', 'driver').maybeSingle();
    if (data) return true;
    const { data: d2 } = await supabase.from('order_reviews').select('id').eq('order_id', orderId).maybeSingle();
    return !!d2;
  } catch { return false; }
}

export async function fetchOrderById(orderId: string, userId: string) {
  // 1. Busca o pedido + restaurante + itens (sem join do driver para não quebrar)
  const orderQuery = `
    id, status, total, delivery_fee,
    delivery_address, payment_method, created_at,
    restaurant_id, driver_id, estimated_minutes,
    order_items ( id, quantity, price, product_id, products ( name ) ),
    restaurants ( name, banner_url, phone, latitude, longitude )
  `;
  const { data, error } = await supabase
    .from('orders')
    .select(orderQuery)
    .eq('id', orderId)
    .eq('client_id', userId)
    .maybeSingle();

  if (error) {
    console.error('[fetchOrderById] order error:', JSON.stringify(error));
    return null;
  }
  if (!data) return null;

  const rest = data.restaurants as any;

  // 2. Busca dados do entregador separado (se houver driver_id)
  let driverRecord: any = null;
  if (data.driver_id) {
    const { data: driverData } = await supabase
      .from('drivers')
      .select('id, latitude, longitude, user_id')
      .eq('id', data.driver_id)
      .maybeSingle();
    if (driverData) {
      driverRecord = driverData;
      // Busca nome/telefone na tabela pública users
      if (driverData.user_id) {
        const { data: userData } = await supabase
          .from('users')
          .select('name, phone')
          .eq('id', driverData.user_id)
          .maybeSingle();
        if (userData) {
          driverRecord.profile = userData;
        }
      }
    }
  }

  return {
    id:                data.id,
    status:            data.status || 'pending',
    total:             Number(data.total) || 0,
    subtotal:          Number(data.total) - Number(data.delivery_fee || 0),
    delivery_fee:      Number(data.delivery_fee) || 0,
    delivery_address:  data.delivery_address || '',
    payment_method:    data.payment_method || '',
    created_at:        data.created_at,
    restaurant_id:     data.restaurant_id,
    driver_id:         data.driver_id || null,
    estimated_minutes: data.estimated_minutes || 30,
    restaurant_name:   rest?.name || 'Restaurante',
    restaurant_logo:   rest?.banner_url || null,
    restaurant_phone:  rest?.phone || null,
    restaurant_lat:    rest?.latitude   ? Number(rest.latitude)   : null,
    restaurant_lng:    rest?.longitude  ? Number(rest.longitude)  : null,
    driver_name:       driverRecord?.profile?.name  || null,
    driver_phone:      driverRecord?.profile?.phone || null,
    driver_lat:        driverRecord?.latitude  ? Number(driverRecord.latitude)  : null,
    driver_lng:        driverRecord?.longitude ? Number(driverRecord.longitude) : null,
    driver_record_id:  driverRecord?.id || null,
    order_items: (data.order_items || []).map((i: any) => ({
      product_name: i.products?.name || 'Item',
      quantity:     i.quantity,
      unit_price:   Number(i.price) || 0,
    })),
  };
}

export function subscribeToOrder(
  orderId: string,
  callback: (order: any) => void,
  tag: string = 'default',
) {
  const channelName = `order_${tag}_${orderId}`;
  const existing = supabase.getChannels().find((ch: any) => ch.topic === `realtime:${channelName}`);
  if (existing) supabase.removeChannel(existing);
  return supabase
    .channel(channelName)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${orderId}` }, (p) => callback(p.new))
    .subscribe();
}

export function subscribeToDriverLocation(
  driverId: string,
  callback: (lat: number, lng: number) => void,
) {
  return supabase
    .channel(`driver_loc_${driverId}`)
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'drivers', filter: `id=eq.${driverId}` },
      (p) => {
        const lat = p.new?.latitude;
        const lng = p.new?.longitude;
        if (lat != null && lng != null) callback(Number(lat), Number(lng));
      },
    )
    .subscribe();
}
