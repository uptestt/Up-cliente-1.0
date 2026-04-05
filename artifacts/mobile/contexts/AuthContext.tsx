import React, { createContext, useState, useEffect, ReactNode } from 'react';
import { supabase } from '../lib/supabase';
import type { Session, User } from '@supabase/supabase-js';

interface AddressData {
  street: string;
  number: string;
  neighborhood: string;
  city: string;
  state: string;
  cep: string;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (email: string, password: string, name: string, phone?: string, fullAddress?: string, addressData?: AddressData) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);
    }).catch(() => setLoading(false));

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);
    });
    return () => subscription.unsubscribe();
  }, []);

  const signIn = async (email: string, password: string) => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        if (error.message?.toLowerCase().includes('invalid login credentials') ||
            error.message?.toLowerCase().includes('invalid credentials')) {
          return { error: 'E-mail ou senha incorretos. Verifique e tente novamente.' };
        }
        return { error: error.message };
      }
      if (data.user) {
        const userEmail = (data.user.email ?? '').toLowerCase();

        // Busca por email (mais confiável que UUID para contas criadas externamente)
        // Tenta primeiro por id (auth UUID), depois por email como fallback
        let userRow: { role: string } | null = null;
        const { data: byId } = await supabase
          .from('users')
          .select('role')
          .eq('id', data.user.id)
          .maybeSingle();

        if (byId) {
          userRow = byId;
        } else if (userEmail) {
          const { data: byEmail } = await supabase
            .from('users')
            .select('role')
            .eq('email', userEmail)
            .maybeSingle();
          userRow = byEmail;
        }

        // Se encontrou linha e o role NÃO é cliente → bloqueia
        if (userRow?.role && userRow.role !== 'client' && userRow.role !== 'cliente') {
          await supabase.auth.signOut();
          if (userRow.role === 'restaurant') {
            return { error: 'Esta conta é de restaurante. Use o app UP Empresas para entrar.' };
          }
          if (userRow.role === 'driver') {
            return { error: 'Esta conta é de entregador. Use o app de entregas para entrar.' };
          }
          return { error: 'Acesso negado. Este app é exclusivo para clientes.' };
        }
        // role é 'client', 'cliente', ou conta não encontrada na tabela → OK
      }
      return { error: null };
    } catch (e: any) {
      return { error: e?.message || 'Erro ao fazer login. Verifique sua conexão e tente novamente.' };
    }
  };

  const signUp = async (
    email: string,
    password: string,
    name: string,
    phone?: string,
    fullAddress?: string,
    addressData?: AddressData,
  ) => {
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { name, role: 'client', phone: phone || null } },
      });
      if (error) return { error: error.message };

      if (data.user) {
        await supabase.from('users').upsert(
          { id: data.user.id, name: name.trim(), email: email.trim().toLowerCase(), role: 'client', phone: phone || null },
          { onConflict: 'id' }
        );

        if (addressData) {
          await supabase.from('user_profiles').upsert(
            { user_id: data.user.id, address: fullAddress || '', city: addressData.city, postal_code: addressData.cep, avatar_url: null },
            { onConflict: 'user_id' }
          );
        }
      }
      return { error: null };
    } catch (e: any) {
      return { error: e?.message || 'Erro ao criar conta. Verifique sua conexão.' };
    }
  };

  const signOut = async () => {
    // Limpa imediatamente — o NavigationGuard redireciona para /login
    setUser(null);
    setSession(null);
    await supabase.auth.signOut().catch(() => {});
  };

  return (
    <AuthContext.Provider value={{ user, session, loading, signIn, signUp, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}
