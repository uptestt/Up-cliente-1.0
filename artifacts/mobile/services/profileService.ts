import { supabase } from '../lib/supabase';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  avatar_url: string | null;
  address: string | null;
  city: string | null;
  postal_code: string | null;
}

export interface Notification {
  id: string;
  title: string;
  message: string;
  read: boolean;
  created_at: string;
}

export interface Address {
  id: string;
  street: string;
  city: string;
  postal_code: string;
}

export interface PaymentMethod {
  id: string;
  type: string;
  last_digits: string | null;
  created_at: string;
}

export async function fetchUserProfile(userId: string): Promise<UserProfile | null> {
  try {
    const [userRes, profileRes] = await Promise.all([
      supabase.from('users').select('id, name, email, phone, role').eq('id', userId).single(),
      supabase.from('user_profiles').select('avatar_url, address, city, postal_code').eq('user_id', userId).single(),
    ]);

    if (userRes.error || !userRes.data) return null;

    return {
      ...userRes.data,
      avatar_url: profileRes.data?.avatar_url ?? null,
      address: profileRes.data?.address ?? null,
      city: profileRes.data?.city ?? null,
      postal_code: profileRes.data?.postal_code ?? null,
    };
  } catch {
    return null;
  }
}

export async function fetchOrdersCount(userId: string): Promise<number> {
  try {
    const { count, error } = await supabase
      .from('orders')
      .select('id', { count: 'exact', head: true })
      .eq('client_id', userId);
    if (error) return 0;
    return count ?? 0;
  } catch {
    return 0;
  }
}

export async function fetchFavoritesCount(userId: string): Promise<number> {
  try {
    const { count, error } = await supabase
      .from('favorites')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId);
    if (error) return 0;
    return count ?? 0;
  } catch {
    return 0;
  }
}

export async function fetchReviewsCount(userId: string): Promise<number> {
  try {
    const { count, error } = await supabase
      .from('reviews')
      .select('id', { count: 'exact', head: true })
      .eq('client_id', userId);
    if (error) return 0;
    return count ?? 0;
  } catch {
    return 0;
  }
}

export async function fetchNotifications(userId: string): Promise<Notification[]> {
  try {
    const { data, error } = await supabase
      .from('notifications')
      .select('id, title, message, read, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(30);
    if (error || !data) return [];
    return data;
  } catch {
    return [];
  }
}

// Busca endereços usados pelo usuário nos pedidos anteriores
export async function fetchAddresses(userId: string): Promise<Address[]> {
  try {
    const { data, error } = await supabase
      .from('orders')
      .select('delivery_address, created_at')
      .eq('client_id', userId)
      .not('delivery_address', 'is', null)
      .order('created_at', { ascending: false });
    if (error || !data) return [];

    const seen = new Set<string>();
    return data
      .filter((r) => {
        const addr = (r.delivery_address || '').trim();
        if (!addr || seen.has(addr)) return false;
        seen.add(addr);
        return true;
      })
      .map((r, i) => ({
        id: String(i),
        street: r.delivery_address,
        city: '',
        postal_code: '',
      }));
  } catch {
    return [];
  }
}

export async function fetchPaymentMethods(userId: string): Promise<PaymentMethod[]> {
  try {
    const { data, error } = await supabase
      .from('payment_methods')
      .select('id, type, last_digits, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (error || !data) return [];
    return data;
  } catch {
    return [];
  }
}

export function subscribeToNotifications(userId: string, onNew: (n: Notification) => void) {
  return supabase
    .channel(`notifications_${userId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'notifications',
        filter: `user_id=eq.${userId}`,
      },
      (payload) => onNew(payload.new as Notification)
    )
    .subscribe();
}

export async function markNotificationRead(id: string) {
  await supabase.from('notifications').update({ read: true }).eq('id', id);
}

export async function updateUserProfile(
  userId: string,
  data: {
    name?: string;
    phone?: string;
    address?: string;
    city?: string;
    postal_code?: string;
  }
): Promise<{ error: string | null }> {
  try {
    if (data.name !== undefined || data.phone !== undefined) {
      const userUpdate: Record<string, any> = {};
      if (data.name !== undefined) userUpdate.name = data.name;
      if (data.phone !== undefined) userUpdate.phone = data.phone;
      const { error } = await supabase.from('users').update(userUpdate).eq('id', userId);
      if (error) return { error: error.message };
    }
    if (data.address !== undefined || data.city !== undefined || data.postal_code !== undefined) {
      const profileUpdate: Record<string, any> = {};
      if (data.address !== undefined) profileUpdate.address = data.address;
      if (data.city !== undefined) profileUpdate.city = data.city;
      if (data.postal_code !== undefined) profileUpdate.postal_code = data.postal_code;
      await supabase.from('user_profiles').upsert({ user_id: userId, ...profileUpdate }, { onConflict: 'user_id' });
    }
    return { error: null };
  } catch (e: any) {
    return { error: e?.message || 'Erro ao atualizar perfil.' };
  }
}

export async function updateEmail(newEmail: string): Promise<{ error: string | null }> {
  try {
    const { error } = await supabase.auth.updateUser({ email: newEmail });
    if (error) return { error: error.message };
    return { error: null };
  } catch (e: any) {
    return { error: e?.message || 'Erro ao atualizar e-mail.' };
  }
}

export async function updatePassword(newPassword: string): Promise<{ error: string | null }> {
  try {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) return { error: error.message };
    return { error: null };
  } catch (e: any) {
    return { error: e?.message || 'Erro ao atualizar senha.' };
  }
}

export async function fetchSavedAddress(userId: string): Promise<{
  address: string | null;
  city: string | null;
  postal_code: string | null;
} | null> {
  try {
    const { data } = await supabase
      .from('user_profiles')
      .select('address, city, postal_code')
      .eq('user_id', userId)
      .maybeSingle();
    return data ?? null;
  } catch {
    return null;
  }
}
