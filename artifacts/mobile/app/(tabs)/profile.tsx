import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  Alert, Modal, FlatList, ActivityIndicator, Platform,
  TextInput, KeyboardAvoidingView,
} from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../../hooks/useAuth';
import { Colors, Radius, Shadow, Fonts, Gradient } from '../../constants/theme';
import {
  fetchUserProfile, fetchOrdersCount, fetchNotifications,
  fetchAddresses, subscribeToNotifications, markNotificationRead,
  updateUserProfile, updateEmail, updatePassword,
  type UserProfile, type Notification, type Address,
} from '../../services/profileService';
import { fetchFavorites } from '../../services/restaurantService';
import { fetchAddressByCep, formatCep, formatPhone } from '../../services/cepService';

// ── Bottom sheet ───────────────────────────────────────────────────────────────
function SheetModal({ visible, title, onClose, children }: {
  visible: boolean; title: string; onClose: () => void; children: React.ReactNode;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <TouchableOpacity style={sh.backdrop} activeOpacity={1} onPress={onClose} />
      <View style={sh.sheet}>
        <View style={sh.handle} />
        <View style={sh.titleRow}>
          <Text style={sh.title}>{title}</Text>
          <TouchableOpacity onPress={onClose} hitSlop={12}>
            <MaterialIcons name="close" size={22} color={Colors.textSecondary} />
          </TouchableOpacity>
        </View>
        {children}
      </View>
    </Modal>
  );
}

const sh = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet:    { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '92%', position: 'absolute', bottom: 0, left: 0, right: 0, paddingBottom: 32 },
  handle:   { width: 40, height: 4, backgroundColor: Colors.border, borderRadius: 2, alignSelf: 'center', marginTop: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: Colors.border },
  title:    { fontSize: 17, fontFamily: Fonts.bold, color: Colors.text },
});

// ── Edit profile form ──────────────────────────────────────────────────────────
interface EditForm {
  name:        string;
  phone:       string;
  cep:         string;
  street:      string;
  numero:      string;
  quadra:      string;
  lote:        string;
  bairro:      string;
  cidade:      string;
  newEmail:    string;
  newPassword: string;
  confirmPass: string;
}

function EditProfileSheet({ visible, onClose, profile, userId, userEmail, onSaved }: {
  visible:    boolean;
  onClose:    () => void;
  profile:    UserProfile | null;
  userId:     string;
  userEmail:  string;
  onSaved:    () => void;
}) {
  const [form, setForm]             = useState<EditForm>({ name: '', phone: '', cep: '', street: '', numero: '', quadra: '', lote: '', bairro: '', cidade: '', newEmail: '', newPassword: '', confirmPass: '' });
  const [cepLoading, setCepLoading] = useState(false);
  const [saving, setSaving]         = useState(false);
  const [errors, setErrors]         = useState<Record<string, string>>({});
  const [showPass, setShowPass]     = useState(false);

  useEffect(() => {
    if (!visible || !profile) return;
    const addrStr     = profile.address || '';
    const quadraMatch = addrStr.match(/Quadra\s+(\S+)/i);
    const loteMatch   = addrStr.match(/Lote\s+(\S+)/i);
    const numeroMatch = addrStr.match(/nº\s*(\S+)/i);
    const cepRaw      = (profile.postal_code || '').replace(/\D/g, '');
    setForm({
      name:        profile.name  || '',
      phone:       profile.phone ? formatPhone(profile.phone) : '',
      cep:         cepRaw.length === 8 ? `${cepRaw.slice(0, 5)}-${cepRaw.slice(5)}` : cepRaw,
      street:      addrStr.split(',')[0]?.trim() || '',
      numero:      numeroMatch?.[1] || '',
      quadra:      quadraMatch?.[1] || '',
      lote:        loteMatch?.[1]   || '',
      bairro:      '',
      cidade:      profile.city  || '',
      newEmail:    '',
      newPassword: '',
      confirmPass: '',
    });
    setErrors({});
  }, [visible, profile]);

  const set = (key: keyof EditForm) => (val: string) => {
    setForm((f) => ({ ...f, [key]: val }));
    setErrors((e) => ({ ...e, [key]: undefined as any }));
  };

  const handleCepBlur = async () => {
    const digits = form.cep.replace(/\D/g, '');
    if (digits.length !== 8) return;
    setCepLoading(true);
    const data = await fetchAddressByCep(digits);
    setCepLoading(false);
    if (data.found) {
      setForm((f) => ({
        ...f,
        street: data.street       || f.street,
        bairro: data.neighborhood || f.bairro,
        cidade: `${data.city}/${data.state}`,
      }));
    }
  };

  const validate = () => {
    const e: Record<string, string> = {};
    if (!form.name.trim()) e.name = 'Nome obrigatório';
    const ph = form.phone.replace(/\D/g, '');
    if (!ph || ph.length < 10) e.phone = 'Telefone inválido';
    if (!form.numero.trim()) e.numero = 'Número obrigatório';
    if (!form.quadra.trim()) e.quadra = 'Quadra obrigatória';
    if (form.newEmail && !/\S+@\S+\.\S+/.test(form.newEmail)) e.newEmail = 'E-mail inválido';
    if (form.newPassword && form.newPassword.length < 6) e.newPassword = 'Mínimo 6 caracteres';
    if (form.newPassword && form.newPassword !== form.confirmPass) e.confirmPass = 'As senhas não coincidem';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSave = async () => {
    if (!validate()) return;
    setSaving(true);

    const fullAddress = [
      form.street,
      form.numero ? `nº ${form.numero}` : '',
      form.quadra ? `Quadra ${form.quadra}` : '',
      form.lote   ? `Lote ${form.lote}` : '',
      form.bairro,
      form.cidade,
    ].filter(Boolean).join(', ');

    const tasks: Promise<{ error: string | null }>[] = [
      updateUserProfile(userId, {
        name:        form.name.trim(),
        phone:       form.phone.replace(/\D/g, ''),
        address:     fullAddress,
        city:        form.cidade,
        postal_code: form.cep.replace(/\D/g, ''),
      }),
    ];
    if (form.newEmail.trim())    tasks.push(updateEmail(form.newEmail.trim()));
    if (form.newPassword.trim()) tasks.push(updatePassword(form.newPassword));

    const results = await Promise.all(tasks);
    setSaving(false);

    const firstError = results.find((r) => r.error)?.error;
    if (firstError) {
      Alert.alert('Erro ao salvar', firstError);
    } else {
      const msgs: string[] = ['Perfil atualizado!'];
      if (form.newEmail.trim())    msgs.push('Confirme seu novo e-mail pelo link enviado.');
      if (form.newPassword.trim()) msgs.push('Senha alterada com sucesso.');
      Alert.alert('Pronto', msgs.join('\n'), [{ text: 'OK', onPress: () => { onSaved(); onClose(); } }]);
    }
  };

  const FRow = ({ label, value, onChange, placeholder, icon, kbd = 'default', fieldKey, required = false, editable = true, secureEntry = false, onToggleSecure }: any) => (
    <View style={ef.group}>
      <Text style={ef.label}>{label}{required ? ' *' : ''}</Text>
      <View style={[ef.row, errors[fieldKey] && ef.rowErr, !editable && { backgroundColor: '#F5F5F5' }]}>
        {icon && <MaterialIcons name={icon} size={16} color={Colors.textLight} style={{ marginRight: 6 }} />}
        <TextInput
          style={[ef.input, !editable && { color: Colors.textSecondary }]}
          placeholder={placeholder}
          placeholderTextColor={Colors.textLight}
          value={value}
          onChangeText={onChange}
          keyboardType={kbd}
          editable={editable}
          autoCorrect={false}
          autoCapitalize={secureEntry ? 'none' : 'sentences'}
          secureTextEntry={secureEntry && !showPass}
        />
        {onToggleSecure && (
          <TouchableOpacity onPress={onToggleSecure} hitSlop={10}>
            <MaterialIcons name={showPass ? 'visibility-off' : 'visibility'} size={18} color={Colors.textLight} />
          </TouchableOpacity>
        )}
      </View>
      {errors[fieldKey] ? <Text style={ef.err}>{errors[fieldKey]}</Text> : null}
    </View>
  );

  return (
    <SheetModal visible={visible} title="Editar perfil" onClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 24, gap: 4 }}
        >
          {/* ── Dados pessoais ── */}
          <Text style={ef.section}>Dados pessoais</Text>
          <FRow label="Nome completo" value={form.name}  onChange={set('name')}  placeholder="Seu nome" icon="person" fieldKey="name" required />
          <View style={ef.group}>
            <Text style={ef.label}>Telefone *</Text>
            <View style={[ef.row, errors.phone && ef.rowErr]}>
              <MaterialIcons name="phone" size={16} color={Colors.textLight} style={{ marginRight: 6 }} />
              <TextInput
                style={ef.input}
                placeholder="(00) 00000-0000"
                placeholderTextColor={Colors.textLight}
                value={form.phone}
                onChangeText={(t) => set('phone')(formatPhone(t))}
                keyboardType="phone-pad"
              />
            </View>
            {errors.phone ? <Text style={ef.err}>{errors.phone}</Text> : null}
          </View>

          {/* ── Endereço ── */}
          <Text style={[ef.section, { marginTop: 12 }]}>Endereço de entrega</Text>
          <View style={ef.group}>
            <Text style={ef.label}>CEP</Text>
            <View style={ef.row}>
              <MaterialIcons name="location-on" size={16} color={Colors.textLight} style={{ marginRight: 6 }} />
              <TextInput
                style={ef.input}
                placeholder="00000-000"
                placeholderTextColor={Colors.textLight}
                value={form.cep}
                onChangeText={(t) => set('cep')(formatCep(t))}
                onBlur={handleCepBlur}
                keyboardType="numeric"
                maxLength={9}
              />
              {cepLoading && <ActivityIndicator size="small" color={Colors.primary} />}
            </View>
          </View>
          <FRow label="Rua" value={form.street} onChange={set('street')} placeholder="Rua das Flores" icon="home" fieldKey="street" />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <FRow label="Número" value={form.numero} onChange={set('numero')} placeholder="123" fieldKey="numero" required />
            </View>
            <View style={{ flex: 1 }}>
              <FRow label="Quadra" value={form.quadra} onChange={set('quadra')} placeholder="Ex: 5" fieldKey="quadra" required />
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <FRow label="Lote" value={form.lote} onChange={set('lote')} placeholder="Ex: 12" fieldKey="lote" />
            </View>
            <View style={{ flex: 1.5 }}>
              <FRow label="Bairro" value={form.bairro} onChange={set('bairro')} placeholder="Centro" icon="map" fieldKey="bairro" />
            </View>
          </View>
          <FRow label="Cidade / Estado" value={form.cidade} onChange={set('cidade')} placeholder="Goiânia/GO" icon="place" fieldKey="cidade" />

          {/* ── Acesso ── */}
          <Text style={[ef.section, { marginTop: 16 }]}>Acesso à conta</Text>
          <View style={ef.group}>
            <Text style={ef.label}>E-mail atual</Text>
            <View style={[ef.row, { backgroundColor: '#F5F5F5' }]}>
              <MaterialIcons name="email" size={16} color={Colors.textLight} style={{ marginRight: 6 }} />
              <Text style={[ef.input, { color: Colors.textSecondary }]}>{userEmail}</Text>
            </View>
          </View>
          <FRow
            label="Novo e-mail (opcional)"
            value={form.newEmail}
            onChange={set('newEmail')}
            placeholder="novo@email.com"
            icon="email"
            fieldKey="newEmail"
            kbd="email-address"
          />
          <FRow
            label="Nova senha (opcional)"
            value={form.newPassword}
            onChange={set('newPassword')}
            placeholder="Mínimo 6 caracteres"
            icon="lock"
            fieldKey="newPassword"
            secureEntry
            onToggleSecure={() => setShowPass((p) => !p)}
          />
          {form.newPassword.length > 0 && (
            <FRow
              label="Confirmar nova senha"
              value={form.confirmPass}
              onChange={set('confirmPass')}
              placeholder="Repita a nova senha"
              icon="lock-outline"
              fieldKey="confirmPass"
              secureEntry
            />
          )}

          <TouchableOpacity
            style={[ef.saveBtn, saving && { opacity: 0.7 }]}
            onPress={handleSave}
            disabled={saving}
            activeOpacity={0.85}
          >
            {saving
              ? <ActivityIndicator color="#fff" />
              : (
                <>
                  <MaterialIcons name="save" size={18} color="#fff" />
                  <Text style={ef.saveBtnText}>Salvar alterações</Text>
                </>
              )
            }
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SheetModal>
  );
}

const ef = StyleSheet.create({
  section:  { fontSize: 11, fontFamily: Fonts.bold, color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 },
  group:    { marginBottom: 12 },
  label:    { fontSize: 13, fontFamily: Fonts.semiBold, color: Colors.text, marginBottom: 5 },
  row:      { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.surface, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 12, height: 46 },
  rowErr:   { borderColor: Colors.error },
  input:    { flex: 1, fontSize: 14, fontFamily: Fonts.regular, color: Colors.text },
  err:      { fontSize: 11, color: Colors.error, fontFamily: Fonts.regular, marginTop: 3 },
  saveBtn:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: Colors.primary, borderRadius: Radius.md, paddingVertical: 14, marginTop: 8 },
  saveBtnText: { fontSize: 15, fontFamily: Fonts.bold, color: '#fff' },
});

// ── Main screen ────────────────────────────────────────────────────────────────
export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { user, signOut } = useAuth();
  const router = useRouter();

  const [profile,       setProfile]       = useState<UserProfile | null>(null);
  const [ordersCount,   setOrdersCount]   = useState(0);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [addresses,     setAddresses]     = useState<Address[]>([]);
  const [favorites,     setFavorites]     = useState<any[]>([]);
  const [loading,       setLoading]       = useState(true);

  const [showNotifications, setShowNotifications] = useState(false);
  const [showAddresses,     setShowAddresses]     = useState(false);
  const [showFavorites,     setShowFavorites]     = useState(false);
  const [showEditProfile,   setShowEditProfile]   = useState(false);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const load = useCallback(async () => {
    if (!user) { setLoading(false); return; }
    setLoading(true);
    const [prof, orders, notifs, addrs, favs] = await Promise.all([
      fetchUserProfile(user.id),
      fetchOrdersCount(user.id),
      fetchNotifications(user.id),
      fetchAddresses(user.id),
      fetchFavorites(user.id),
    ]);
    setProfile(prof);
    setOrdersCount(orders);
    setNotifications(notifs);
    setAddresses(addrs);
    setFavorites(favs);
    setLoading(false);
  }, [user]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!user) return;
    const channel = subscribeToNotifications(user.id, (n) =>
      setNotifications((prev) => [n, ...prev])
    );
    return () => { channel.unsubscribe(); };
  }, [user]);

  const handleReadNotification = async (id: string) => {
    await markNotificationRead(id);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  const handleLogout = () => {
    if (Platform.OS === 'web') {
      if (window.confirm('Tem certeza que deseja sair da conta?')) signOut();
      return;
    }
    Alert.alert('Sair da conta', 'Tem certeza que deseja sair?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sair', style: 'destructive', onPress: () => signOut() },
    ]);
  };

  const displayName = profile?.name
    || user?.user_metadata?.name
    || user?.email?.split('@')[0]
    || 'Usuário';
  const initials = displayName.split(' ').map((w: string) => w[0]).slice(0, 2).join('').toUpperCase();
  const locationLabel = profile?.city
    ? `${profile.city}${profile.postal_code ? ` · ${profile.postal_code}` : ''}`
    : '';

  const menuItems = [
    { icon: 'edit', label: 'Editar perfil', badge: null, onPress: () => setShowEditProfile(true) },
    { icon: 'receipt-long', label: 'Histórico de pedidos', badge: ordersCount > 0 ? ordersCount : null, onPress: () => router.push('/(tabs)/orders') },
    { icon: 'favorite', label: 'Restaurantes favoritos', badge: favorites.length > 0 ? favorites.length : null, onPress: () => setShowFavorites(true), pink: true },
    { icon: 'location-on', label: 'Meus endereços', badge: (profile?.address ? 1 : 0) + addresses.length > 0 ? (profile?.address ? 1 : 0) + addresses.length : null, onPress: () => setShowAddresses(true) },
    { icon: 'notifications', label: 'Notificações', badge: unreadCount > 0 ? unreadCount : null, onPress: () => setShowNotifications(true) },
    { icon: 'help-outline', label: 'Ajuda e suporte', badge: null, onPress: () => Alert.alert('Suporte', 'suporte@upapp.com.br') },
    { icon: 'info-outline', label: 'Sobre o app', badge: null, onPress: () => Alert.alert('UP Cliente', 'Versão 1.0.0\nDelivery rápido e fácil') },
  ];

  return (
    <View style={s.root}>
      <LinearGradient colors={Gradient.primary} start={Gradient.start} end={Gradient.end} style={{ paddingTop: insets.top }}>
        <View style={s.header}>
          <View style={s.headerTop}>
            <Text style={s.headerTitle}>Meu Perfil</Text>
            <TouchableOpacity style={s.notifBtn} onPress={() => setShowNotifications(true)}>
              <MaterialIcons name="notifications" size={24} color="#fff" />
              {unreadCount > 0 && (
                <View style={s.badge}>
                  <Text style={s.badgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>

          <View style={s.avatarRow}>
            <View style={s.avatarWrap}>
              <Text style={s.avatarText}>{initials}</Text>
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={s.userName} numberOfLines={1}>{displayName}</Text>
              <Text style={s.userSub}>{user?.email}</Text>
              {profile?.phone ? <Text style={s.userSub}>{profile.phone}</Text> : null}
              {locationLabel ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                  <MaterialIcons name="location-on" size={12} color="rgba(255,255,255,0.65)" />
                  <Text style={s.userLocation}>{locationLabel}</Text>
                </View>
              ) : null}
            </View>
            <TouchableOpacity
              onPress={() => setShowEditProfile(true)}
              style={s.editBtn}
              hitSlop={8}
            >
              <MaterialIcons name="edit" size={18} color="#fff" />
            </TouchableOpacity>
          </View>

          <View style={s.statsRow}>
            {[
              { value: ordersCount,      label: 'Pedidos' },
              { value: favorites.length, label: 'Favoritos' },
              { value: addresses.length, label: 'Endereços' },
            ].map((item, i) => (
              <View key={i} style={[s.statCell, i > 0 && { borderLeftWidth: 1, borderLeftColor: 'rgba(255,255,255,0.2)' }]}>
                <Text style={s.statValue}>{loading ? '—' : item.value}</Text>
                <Text style={s.statLabel}>{item.label}</Text>
              </View>
            ))}
          </View>
        </View>
      </LinearGradient>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 120 }}>
        <View style={s.card}>
          <Text style={s.sectionTitle}>Minha conta</Text>
          {menuItems.map((item, i) => (
            <TouchableOpacity
              key={i}
              style={[s.menuRow, i === 0 && { borderTopWidth: 0 }]}
              onPress={item.onPress}
              activeOpacity={0.7}
            >
              <View style={[s.menuIcon, (item as any).pink && s.menuIconPink]}>
                <MaterialIcons
                  name={item.icon as any}
                  size={20}
                  color={(item as any).pink ? '#E53E6A' : Colors.primary}
                />
              </View>
              <Text style={s.menuLabel}>{item.label}</Text>
              {item.badge != null && (
                <View style={s.menuBadge}>
                  <Text style={s.menuBadgeText}>{item.badge}</Text>
                </View>
              )}
              <MaterialIcons name="chevron-right" size={20} color={Colors.textLight} />
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity style={s.logoutBtn} onPress={handleLogout} activeOpacity={0.85}>
          <LinearGradient colors={Gradient.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.logoutGrad}>
            <MaterialIcons name="logout" size={20} color="#fff" />
            <Text style={s.logoutText}>Sair da conta</Text>
          </LinearGradient>
        </TouchableOpacity>

        <Text style={s.version}>UP Cliente · v1.0.0</Text>
      </ScrollView>

      {/* Editar perfil */}
      {user && (
        <EditProfileSheet
          visible={showEditProfile}
          onClose={() => setShowEditProfile(false)}
          profile={profile}
          userId={user.id}
          userEmail={user.email || ''}
          onSaved={load}
        />
      )}

      {/* Notificações */}
      <SheetModal visible={showNotifications} title="Notificações" onClose={() => setShowNotifications(false)}>
        {notifications.length === 0 ? (
          <View style={s.empty}>
            <MaterialIcons name="notifications-none" size={52} color={Colors.border} />
            <Text style={s.emptyText}>Nenhuma notificação</Text>
          </View>
        ) : (
          <FlatList
            data={notifications}
            keyExtractor={(n) => n.id}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, gap: 8, paddingBottom: 16 }}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[s.notifItem, !item.read && s.notifItemUnread]}
                onPress={() => handleReadNotification(item.id)}
                activeOpacity={0.8}
              >
                <View style={[s.notifDot, item.read && { backgroundColor: Colors.border }]} />
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={s.notifTitle}>{item.title}</Text>
                  <Text style={s.notifMsg}>{item.message}</Text>
                  <Text style={s.notifDate}>{new Date(item.created_at).toLocaleDateString('pt-BR')}</Text>
                </View>
              </TouchableOpacity>
            )}
          />
        )}
      </SheetModal>

      {/* Endereços */}
      <SheetModal visible={showAddresses} title="Meus endereços" onClose={() => setShowAddresses(false)}>
        {(() => {
          const hasProfileAddr = !!(profile?.address);
          const hasListAddrs   = addresses.length > 0;
          if (!hasProfileAddr && !hasListAddrs) {
            return (
              <View style={s.empty}>
                <MaterialIcons name="location-off" size={52} color={Colors.border} />
                <Text style={s.emptyText}>Nenhum endereço cadastrado</Text>
                <Text style={s.emptyHint}>Ao finalizar um pedido, seu endereço fica salvo aqui</Text>
              </View>
            );
          }
          return (
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, gap: 10, paddingBottom: 24 }}
            >
              {hasProfileAddr && (
                <View>
                  <Text style={s.addrSectionLabel}>Endereço de entrega</Text>
                  <View style={[s.addrItem, { borderColor: Colors.primary + '30', borderWidth: 1 }]}>
                    <View style={[s.addrIcon, { backgroundColor: Colors.primary + '14' }]}>
                      <MaterialIcons name="location-on" size={20} color={Colors.primary} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={s.addrStreet}>{profile!.address}</Text>
                      {profile?.city ? <Text style={s.addrCity}>{profile.city}{profile.postal_code ? ` — CEP ${profile.postal_code}` : ''}</Text> : null}
                    </View>
                    <MaterialIcons name="check-circle" size={18} color={Colors.success} />
                  </View>
                </View>
              )}
              {hasListAddrs && (
                <View style={{ gap: 8 }}>
                  <Text style={s.addrSectionLabel}>Endereços usados em pedidos</Text>
                  {addresses.map((item) => (
                    <View key={item.id} style={s.addrItem}>
                      <View style={s.addrIcon}>
                        <MaterialIcons name="location-on" size={20} color={Colors.primary} />
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={s.addrStreet}>{item.street}</Text>
                        {(item.city || item.postal_code) ? (
                          <Text style={s.addrCity}>{item.city}{item.postal_code ? ` — CEP ${item.postal_code}` : ''}</Text>
                        ) : null}
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </ScrollView>
          );
        })()}
      </SheetModal>

      {/* Favoritos */}
      <SheetModal visible={showFavorites} title="Restaurantes favoritos" onClose={() => setShowFavorites(false)}>
        {favorites.length === 0 ? (
          <View style={s.empty}>
            <MaterialIcons name="favorite-border" size={52} color={Colors.border} />
            <Text style={s.emptyText}>Nenhum favorito ainda</Text>
            <Text style={s.emptyHint}>Toque no coração em um restaurante para favoritar</Text>
          </View>
        ) : (
          <FlatList
            data={favorites}
            keyExtractor={(f) => f.id}
            contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, gap: 10, paddingBottom: 16 }}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={s.favItem}
                onPress={() => { setShowFavorites(false); router.push({ pathname: '/restaurant/[id]', params: { id: item.id } }); }}
                activeOpacity={0.85}
              >
                <Image source={{ uri: item.logo || item.image }} style={s.favImg} contentFit="cover" />
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={s.favName}>{item.name}</Text>
                  <Text style={s.favCat}>{item.category}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <MaterialIcons name="star" size={11} color={Colors.star} />
                    <Text style={s.favMeta}>{item.rating}</Text>
                    <Text style={{ color: Colors.textLight, fontSize: 10 }}>·</Text>
                    <Text style={[s.favMeta, { color: item.is_open ? Colors.success : Colors.error }]}>
                      {item.is_open ? 'Aberto' : 'Fechado'}
                    </Text>
                  </View>
                </View>
                <MaterialIcons name="chevron-right" size={20} color={Colors.textLight} />
              </TouchableOpacity>
            )}
          />
        )}
      </SheetModal>
    </View>
  );
}

const s = StyleSheet.create({
  root:        { flex: 1, backgroundColor: '#F5F5F5' },
  header:      { paddingHorizontal: 20, paddingBottom: 22, gap: 18 },
  headerTop:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerTitle: { fontSize: 22, fontFamily: Fonts.extraBold, color: '#fff' },
  notifBtn:    { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  badge:       { position: 'absolute', top: 4, right: 4, backgroundColor: '#fff', borderRadius: 8, minWidth: 16, height: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  badgeText:   { fontSize: 9, fontFamily: Fonts.black, color: Colors.primary },
  avatarRow:   { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatarWrap:  { width: 68, height: 68, borderRadius: 34, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center', borderWidth: 2.5, borderColor: 'rgba(255,255,255,0.45)' },
  avatarText:  { fontSize: 26, fontFamily: Fonts.extraBold, color: '#fff' },
  userName:    { fontSize: 18, fontFamily: Fonts.bold, color: '#fff' },
  userSub:     { fontSize: 12, fontFamily: Fonts.regular, color: 'rgba(255,255,255,0.75)' },
  userLocation:{ fontSize: 11, fontFamily: Fonts.regular, color: 'rgba(255,255,255,0.65)' },
  editBtn:     { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  statsRow:    { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: Radius.md, paddingVertical: 14 },
  statCell:    { flex: 1, alignItems: 'center', gap: 3 },
  statValue:   { fontSize: 22, fontFamily: Fonts.extraBold, color: '#fff' },
  statLabel:   { fontSize: 11, fontFamily: Fonts.regular, color: 'rgba(255,255,255,0.75)' },
  card:        { backgroundColor: '#fff', marginHorizontal: 16, marginTop: 18, borderRadius: Radius.lg, overflow: 'hidden', ...Shadow.sm },
  sectionTitle:{ fontSize: 11, fontFamily: Fonts.bold, color: Colors.textSecondary, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6, textTransform: 'uppercase', letterSpacing: 0.6 },
  menuRow:     { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 14, borderTopWidth: 1, borderTopColor: Colors.border },
  menuIcon:    { width: 36, height: 36, borderRadius: 10, backgroundColor: Colors.primary + '14', alignItems: 'center', justifyContent: 'center' },
  menuIconPink:{ backgroundColor: '#FFE4EC' },
  menuLabel:   { flex: 1, fontSize: 15, fontFamily: Fonts.semiBold, color: Colors.text },
  menuBadge:   { backgroundColor: Colors.primary + '1A', borderRadius: 10, minWidth: 22, height: 22, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  menuBadgeText:{ color: Colors.primary, fontSize: 12, fontFamily: Fonts.bold },
  logoutBtn:   { marginHorizontal: 16, marginTop: 16, borderRadius: Radius.lg, overflow: 'hidden', ...Shadow.sm },
  logoutGrad:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 15 },
  logoutText:  { fontSize: 16, fontFamily: Fonts.bold, color: '#fff' },
  version:     { textAlign: 'center', fontSize: 11, color: Colors.textLight, fontFamily: Fonts.regular, marginTop: 16 },
  empty:       { alignItems: 'center', paddingVertical: 40, gap: 10, paddingHorizontal: 24 },
  emptyText:   { fontSize: 15, color: Colors.textSecondary, fontFamily: Fonts.semiBold },
  emptyHint:   { fontSize: 13, color: Colors.textLight, fontFamily: Fonts.regular, textAlign: 'center' },
  notifItem:      { backgroundColor: Colors.surface, borderRadius: Radius.md, padding: 14, flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  notifItemUnread:{ backgroundColor: Colors.primary + '0E' },
  notifDot:       { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.primary, marginTop: 5 },
  notifTitle:     { fontFamily: Fonts.bold, fontSize: 14, color: Colors.text },
  notifMsg:       { fontFamily: Fonts.regular, fontSize: 13, color: Colors.textSecondary },
  notifDate:      { fontFamily: Fonts.regular, fontSize: 11, color: Colors.textLight },
  addrSectionLabel: { fontSize: 11, fontFamily: Fonts.bold, color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4 },
  addrItem:    { backgroundColor: Colors.surface, borderRadius: Radius.md, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  addrIcon:    { width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.primary + '15', alignItems: 'center', justifyContent: 'center' },
  addrStreet:  { fontFamily: Fonts.bold, fontSize: 14, color: Colors.text },
  addrCity:    { fontFamily: Fonts.regular, fontSize: 12, color: Colors.textSecondary },
  favItem:     { backgroundColor: '#fff', borderRadius: Radius.md, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12, ...Shadow.sm },
  favImg:      { width: 54, height: 54, borderRadius: 12 },
  favName:     { fontFamily: Fonts.bold, fontSize: 15, color: Colors.text },
  favCat:      { fontFamily: Fonts.regular, fontSize: 12, color: Colors.textSecondary },
  favMeta:     { fontSize: 11, fontFamily: Fonts.regular, color: Colors.textSecondary },
});
