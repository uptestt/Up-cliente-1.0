import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  TextInput, Alert, ActivityIndicator, KeyboardAvoidingView, Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Radius, Shadow, Fonts, Gradient, calcServiceFee, fmtBRL } from '../constants/theme';
import { useCart } from '../hooks/useCart';
import { useAuth } from '../hooks/useAuth';
import { createOrder } from '../services/orderService';
import { fetchSavedAddress, updateUserProfile, fetchAddresses } from '../services/profileService';

const ADDR_KEY = '@upcliente:last_address_v2';

const PAYMENT_METHODS = [
  { id: 'pix',         label: 'PIX',              sub: 'Aprovação imediata',  icon: 'qr-code-2',   color: '#16A34A' },
  { id: 'card_credit', label: 'Cartão de crédito', sub: 'Até 12x sem juros',  icon: 'credit-card', color: '#2563EB' },
  { id: 'card_debit',  label: 'Cartão de débito',  sub: 'Débito à vista',     icon: 'credit-card', color: '#7C3AED' },
  { id: 'cash',        label: 'Dinheiro',           sub: 'Pague na entrega',   icon: 'payments',    color: '#D97706' },
];

interface AddrForm {
  cep:         string;
  rua:         string;
  numero:      string;
  quadra:      string;
  lote:        string;
  complemento: string;
  bairro:      string;
  cidade:      string;
}

const emptyForm: AddrForm = { cep: '', rua: '', numero: '', quadra: '', lote: '', complemento: '', bairro: '', cidade: '' };

function formatCep(v: string) {
  const d = v.replace(/\D/g, '').slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

function composeAddress(f: AddrForm): string {
  return [
    f.rua,
    f.numero ? `nº ${f.numero}` : '',
    f.quadra ? `Quadra ${f.quadra}` : '',
    f.lote   ? `Lote ${f.lote}`   : '',
    f.complemento,
    f.bairro,
    f.cidade,
    f.cep ? `CEP ${f.cep}` : '',
  ].filter(Boolean).join(', ');
}

export default function CheckoutScreen() {
  const router  = useRouter();
  const insets  = useSafeAreaInsets();
  const { user } = useAuth();
  const { items, restaurantId, restaurantName, subtotal, deliveryFee, clearCart } = useCart();

  const [addr,          setAddr]          = useState<AddrForm>(emptyForm);
  const [errors,        setErrors]        = useState<Record<string, string>>({});
  const [loadingCep,    setLoadingCep]    = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('pix');
  const [submitting,    setSubmitting]    = useState(false);
  const [step,          setStep]          = useState<'address' | 'payment' | 'review'>('address');
  const [hasSaved,      setHasSaved]      = useState(false);
  const [useSaved,      setUseSaved]      = useState(true);
  const [editingFields, setEditingFields] = useState(false);
  const [editCep,       setEditCep]       = useState('');
  const [editQuadra,    setEditQuadra]    = useState('');
  const [editLote,      setEditLote]      = useState('');
  const [savingEdit,    setSavingEdit]    = useState(false);
  // Endereços de pedidos anteriores (até 2)
  const [prevAddresses, setPrevAddresses] = useState<string[]>([]);
  const [selectedPrev,  setSelectedPrev]  = useState<number | null>(null); // null = novo

  const serviceFee = items.length > 0 ? calcServiceFee(subtotal) : 0;
  const total      = subtotal + (items.length > 0 ? deliveryFee : 0) + serviceFee;

  const clearErr = (key: string) => setErrors((e) => ({ ...e, [key]: undefined as any }));

  // Pre-fill: AsyncStorage → perfil do banco + endereços anteriores
  useEffect(() => {
    (async () => {
      // Carrega últimos 2 endereços de pedidos anteriores
      if (user) {
        const addrs = await fetchAddresses(user.id);
        const last2 = addrs.slice(0, 2).map((a) => a.street).filter(Boolean);
        if (last2.length > 0) {
          setPrevAddresses(last2);
          setSelectedPrev(0); // seleciona o mais recente por padrão
          return; // não precisa carregar form se tem endereços anteriores
        }
      }

      try {
        const saved = await AsyncStorage.getItem(ADDR_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as AddrForm;
          if (parsed.rua && parsed.numero) {
            setAddr(parsed);
            setHasSaved(true);
            setUseSaved(true);
            return;
          }
        }
      } catch { /* continua */ }

      if (!user) return;
      const profile = await fetchSavedAddress(user.id);
      if (profile) {
        const cepRaw = (profile.postal_code || '').replace(/\D/g, '');
        const addrStr = profile.address || '';
        const quadraMatch = addrStr.match(/Quadra\s+(\S+)/i);
        const loteMatch   = addrStr.match(/Lote\s+(\S+)/i);
        const numeroMatch = addrStr.match(/nº\s*(\S+)/i);
        const ruaGuess = addrStr.split(',')[0]?.trim() || '';
        if (ruaGuess || numeroMatch?.[1]) {
          setAddr((prev) => ({
            ...prev,
            cep:    cepRaw.length === 8 ? `${cepRaw.slice(0, 5)}-${cepRaw.slice(5)}` : cepRaw,
            rua:    ruaGuess,
            cidade: profile.city || '',
            quadra: quadraMatch?.[1] || '',
            lote:   loteMatch?.[1]   || '',
            numero: numeroMatch?.[1] || '',
          }));
          setHasSaved(true);
          setUseSaved(true);
        }
      }
    })();
  }, [user]);

  const handleCepBlur = async () => {
    const digits = addr.cep.replace(/\D/g, '');
    if (digits.length !== 8) return;
    setLoadingCep(true);
    try {
      const res  = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
      const data = await res.json();
      if (!data.erro) {
        setAddr((prev) => ({
          ...prev,
          rua:    data.logradouro || prev.rua,
          bairro: data.bairro    || prev.bairro,
          cidade: `${data.localidade}/${data.uf}`,
        }));
      }
    } catch { /* ignora */ } finally {
      setLoadingCep(false);
    }
  };

  const validateAddress = () => {
    const e: Record<string, string> = {};
    if (!addr.cep.trim() || addr.cep.replace(/\D/g, '').length !== 8) e.cep    = 'CEP obrigatório';
    if (!addr.rua.trim())    e.rua    = 'Rua obrigatória';
    if (!addr.numero.trim()) e.numero = 'Número obrigatório';
    if (!addr.quadra.trim()) e.quadra = 'Quadra obrigatória';
    if (!addr.cidade.trim()) e.cidade = 'Cidade obrigatória';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const saveAddressLocally = (a: AddrForm) => {
    AsyncStorage.setItem(ADDR_KEY, JSON.stringify(a)).catch(() => {});
  };

  const saveAddressToDB = async (a: AddrForm) => {
    if (!user) return;
    const cepDigits = a.cep.replace(/\D/g, '');
    await updateUserProfile(user.id, {
      address:     composeAddress(a).split(',').slice(0, -1).join(',').trim(),
      city:        a.cidade,
      postal_code: cepDigits,
    });
  };

  const openEditMode = () => {
    setEditCep(addr.cep);
    setEditQuadra(addr.quadra);
    setEditLote(addr.lote);
    setEditingFields(true);
  };

  const cancelEditMode = () => {
    setEditingFields(false);
    setErrors({});
  };

  const saveEditedFields = async () => {
    if (!editCep || editCep.replace(/\D/g, '').length !== 8) {
      setErrors({ editCep: 'CEP obrigatório (8 dígitos)' });
      return;
    }
    setSavingEdit(true);
    try {
      let newRua = addr.rua;
      let newBairro = addr.bairro;
      let newCidade = addr.cidade;
      const cepDigits = editCep.replace(/\D/g, '');
      if (cepDigits !== addr.cep.replace(/\D/g, '')) {
        try {
          const res  = await fetch(`https://viacep.com.br/ws/${cepDigits}/json/`);
          const data = await res.json();
          if (!data.erro) {
            newRua    = data.logradouro || newRua;
            newBairro = data.bairro    || newBairro;
            newCidade = `${data.localidade}/${data.uf}`;
          }
        } catch { /* mantém existente */ }
      }
      const updated: AddrForm = {
        ...addr,
        cep:    editCep,
        quadra: editQuadra,
        lote:   editLote,
        rua:    newRua,
        bairro: newBairro,
        cidade: newCidade,
      };
      setAddr(updated);
      setEditingFields(false);
      saveAddressLocally(updated);
      saveAddressToDB(updated).catch(() => {});
    } finally {
      setSavingEdit(false);
    }
  };

  const handleNext = async () => {
    if (step === 'address') {
      // Endereço anterior selecionado → vai direto para pagamento
      if (prevAddresses.length > 0 && selectedPrev !== null) {
        setStep('payment');
        return;
      }
      if (hasSaved && useSaved) {
        setStep('payment');
        return;
      }
      if (!validateAddress()) return;
      saveAddressLocally(addr);
      saveAddressToDB(addr).catch(() => {});
      setHasSaved(true);
      setUseSaved(true);
      setStep('payment');
    } else {
      setStep('review');
    }
  };

  const handleConfirm = async () => {
    if (!user) { Alert.alert('Não autenticado', 'Faça login novamente.'); return; }
    if (items.length === 0) { Alert.alert('Carrinho vazio', 'Adicione itens antes de confirmar.'); return; }
    if (!restaurantId) { Alert.alert('Erro', 'Restaurante não identificado.'); return; }

    // Usa endereço anterior selecionado ou o formulário preenchido
    const deliveryAddress = (prevAddresses.length > 0 && selectedPrev !== null)
      ? prevAddresses[selectedPrev]
      : composeAddress(addr);

    setSubmitting(true);
    try {
      const newOrder = await createOrder({
        user_id:          user.id,
        restaurant_id:    restaurantId,
        restaurant_name:  restaurantName || '',
        items: items.map(({ product, quantity }) => ({
          product_id:   product.id,
          product_name: product.name,
          quantity,
          unit_price:   product.price,
          total_price:  product.price * quantity,
        })),
        subtotal,
        delivery_fee: deliveryFee,
        service_fee:  serviceFee,
        total,
        delivery_address: deliveryAddress,
        payment_method:   paymentMethod,
      });

      clearCart();
      if (newOrder?.id) {
        router.replace(`/order/${newOrder.id}`);
      } else {
        router.replace('/(tabs)/orders');
      }
    } catch (err: any) {
      const msg = err?.message || 'Não foi possível finalizar o pedido.';
      Alert.alert('Erro ao confirmar', msg, [{ text: 'OK' }]);
      console.error('[checkout]', err);
    } finally {
      setSubmitting(false);
    }
  };

  const steps: Array<'address' | 'payment' | 'review'> = ['address', 'payment', 'review'];
  const stepLabels = { address: 'Entrega', payment: 'Pagamento', review: 'Confirmar' };
  const stepIdx = steps.indexOf(step);

  const FRow = ({ label, value, onChange, placeholder, icon, kbd = 'default', fieldKey, required = false }: any) => (
    <View style={s.fieldGroup}>
      <Text style={s.fieldLabel}>{label}{required ? ' *' : ''}</Text>
      <View style={[s.fieldRow, errors[fieldKey] && s.fieldRowErr]}>
        {icon && <MaterialIcons name={icon} size={16} color={Colors.textLight} />}
        <TextInput
          style={[s.fieldInput, !icon && { marginLeft: 0 }]}
          placeholder={placeholder}
          placeholderTextColor={Colors.textLight}
          value={value}
          onChangeText={(t) => { onChange(t); clearErr(fieldKey); }}
          keyboardType={kbd}
        />
      </View>
      {errors[fieldKey] ? <Text style={s.fieldErr}>{errors[fieldKey]}</Text> : null}
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={s.container}>
        <LinearGradient colors={['#C94E00', '#E86200', '#FF8C2A']} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={{ paddingTop: insets.top }}>
          <View style={s.header}>
            <TouchableOpacity onPress={() => stepIdx > 0 ? setStep(steps[stepIdx - 1]) : router.back()} hitSlop={10}>
              <MaterialIcons name="arrow-back" size={24} color="#fff" />
            </TouchableOpacity>
            <Text style={s.headerTitle}>Finalizar Pedido</Text>
            <View style={{ width: 34 }} />
          </View>
          <View style={s.stepsRow}>
            {steps.map((st, i) => (
              <React.Fragment key={st}>
                <TouchableOpacity
                  style={[s.stepDot, i <= stepIdx && s.stepDotActive]}
                  onPress={() => i < stepIdx && setStep(st)}
                >
                  {i < stepIdx
                    ? <MaterialIcons name="check" size={14} color="#fff" />
                    : <Text style={[s.stepDotText, i <= stepIdx && { color: Colors.primary }]}>{i + 1}</Text>}
                </TouchableOpacity>
                {i < steps.length - 1 && <View style={[s.stepLine, i < stepIdx && s.stepLineActive]} />}
              </React.Fragment>
            ))}
          </View>
          <Text style={s.stepLabel}>{stepLabels[step]}</Text>
        </LinearGradient>

        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 140 }}
        >
          {/* ─── ETAPA 1: ENDEREÇO ─── */}
          {step === 'address' && (
            <>
              {/* ── Endereços de pedidos anteriores ── */}
              {prevAddresses.length > 0 && (
                <View style={s.section}>
                  <Text style={s.sectionTitle}>Endereços recentes</Text>
                  {prevAddresses.map((prevAddr, i) => (
                    <TouchableOpacity
                      key={i}
                      style={[s.prevAddrCard, selectedPrev === i && s.prevAddrCardActive]}
                      onPress={() => setSelectedPrev(i)}
                      activeOpacity={0.8}
                    >
                      <View style={[s.prevRadio, selectedPrev === i && s.prevRadioActive]}>
                        {selectedPrev === i && <View style={s.prevRadioDot} />}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[s.prevAddrText, selectedPrev === i && { color: Colors.text }]} numberOfLines={2}>{prevAddr}</Text>
                        {i === 0 && <Text style={s.prevAddrSub}>Último pedido</Text>}
                      </View>
                      <MaterialIcons name="location-on" size={18} color={selectedPrev === i ? Colors.primary : Colors.border} />
                    </TouchableOpacity>
                  ))}
                  {/* Opção: novo endereço */}
                  <TouchableOpacity
                    style={[s.prevAddrCard, selectedPrev === null && s.prevAddrCardActive]}
                    onPress={() => setSelectedPrev(null)}
                    activeOpacity={0.8}
                  >
                    <View style={[s.prevRadio, selectedPrev === null && s.prevRadioActive]}>
                      {selectedPrev === null && <View style={s.prevRadioDot} />}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[s.prevAddrText, selectedPrev === null && { color: Colors.text }]}>Novo endereço</Text>
                      <Text style={s.prevAddrSub}>Preencher um endereço diferente</Text>
                    </View>
                    <MaterialIcons name="add-location-alt" size={18} color={selectedPrev === null ? Colors.primary : Colors.border} />
                  </TouchableOpacity>
                </View>
              )}

              {/* Novo endereço — form só aparece quando "Novo endereço" está selecionado */}
              {(prevAddresses.length === 0 || selectedPrev === null) && (
              <>
              {/* Endereço salvo — mostrar resumo e opção de alterar CEP/Quadra/Lote */}
              {hasSaved && useSaved ? (
                <View style={s.section}>
                  <Text style={s.sectionTitle}>Endereço de entrega</Text>
                  <View style={s.savedAddrCard}>
                    <View style={s.savedAddrIcon}>
                      <MaterialIcons name="location-on" size={22} color={Colors.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.savedAddrText}>{composeAddress(addr)}</Text>
                    </View>
                    <MaterialIcons name="check-circle" size={20} color={Colors.success} />
                  </View>

                  {/* Botão Alterar ou Mini-formulário */}
                  {!editingFields ? (
                    <TouchableOpacity style={s.changeAddrBtn} onPress={openEditMode} activeOpacity={0.8}>
                      <MaterialIcons name="edit" size={15} color={Colors.primary} />
                      <Text style={s.changeAddrText}>Alterar endereço</Text>
                    </TouchableOpacity>
                  ) : (
                    <View style={s.miniEditBox}>
                      <Text style={s.miniEditTitle}>Alterar CEP / Quadra / Lote</Text>

                      {/* CEP */}
                      <View style={s.fieldGroup}>
                        <Text style={s.fieldLabel}>CEP *</Text>
                        <View style={[s.fieldRow, errors.editCep && s.fieldRowErr]}>
                          <MaterialIcons name="location-on" size={16} color={Colors.textLight} />
                          <TextInput
                            style={s.fieldInput}
                            placeholder="00000-000"
                            placeholderTextColor={Colors.textLight}
                            value={editCep}
                            onChangeText={(t) => { setEditCep(formatCep(t)); setErrors((e) => ({ ...e, editCep: undefined as any })); }}
                            keyboardType="numeric"
                            maxLength={9}
                          />
                        </View>
                        {errors.editCep ? <Text style={s.fieldErr}>{errors.editCep}</Text> : null}
                      </View>

                      {/* Quadra + Lote */}
                      <View style={{ flexDirection: 'row', gap: 10 }}>
                        <View style={{ flex: 1 }}>
                          <View style={s.fieldGroup}>
                            <Text style={s.fieldLabel}>Quadra</Text>
                            <View style={s.fieldRow}>
                              <TextInput
                                style={[s.fieldInput, { marginLeft: 0 }]}
                                placeholder="Ex: 5"
                                placeholderTextColor={Colors.textLight}
                                value={editQuadra}
                                onChangeText={setEditQuadra}
                                keyboardType="default"
                              />
                            </View>
                          </View>
                        </View>
                        <View style={{ flex: 1 }}>
                          <View style={s.fieldGroup}>
                            <Text style={s.fieldLabel}>Lote</Text>
                            <View style={s.fieldRow}>
                              <TextInput
                                style={[s.fieldInput, { marginLeft: 0 }]}
                                placeholder="Ex: 12"
                                placeholderTextColor={Colors.textLight}
                                value={editLote}
                                onChangeText={setEditLote}
                                keyboardType="default"
                              />
                            </View>
                          </View>
                        </View>
                      </View>

                      {/* Salvar / Cancelar */}
                      <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                        <TouchableOpacity style={s.miniCancelBtn} onPress={cancelEditMode} activeOpacity={0.8}>
                          <Text style={s.miniCancelText}>Cancelar</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={[s.miniSaveBtn, savingEdit && { opacity: 0.6 }]} onPress={saveEditedFields} activeOpacity={0.8} disabled={savingEdit}>
                          {savingEdit
                            ? <ActivityIndicator size="small" color="#fff" />
                            : <Text style={s.miniSaveText}>Salvar</Text>
                          }
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}
                </View>
              ) : (
                <View style={s.section}>
                  <Text style={s.sectionTitle}>Endereço de entrega</Text>
                  {!hasSaved && <Text style={s.sectionHint}>Campos marcados com * são obrigatórios</Text>}

                  {/* CEP */}
                  <View style={s.fieldGroup}>
                    <Text style={s.fieldLabel}>CEP *</Text>
                    <View style={[s.fieldRow, loadingCep && { borderColor: Colors.primary }, errors.cep && s.fieldRowErr]}>
                      <MaterialIcons name="location-on" size={16} color={Colors.textLight} />
                      <TextInput
                        style={s.fieldInput}
                        placeholder="00000-000"
                        placeholderTextColor={Colors.textLight}
                        value={addr.cep}
                        onChangeText={(t) => { setAddr((p) => ({ ...p, cep: formatCep(t) })); clearErr('cep'); }}
                        onBlur={handleCepBlur}
                        keyboardType="numeric"
                        maxLength={9}
                      />
                      {loadingCep && <ActivityIndicator size="small" color={Colors.primary} />}
                    </View>
                    <Text style={s.fieldHint}>Preencha para buscar o endereço automaticamente</Text>
                    {errors.cep ? <Text style={s.fieldErr}>{errors.cep}</Text> : null}
                  </View>

                  <FRow label="Rua / Avenida" value={addr.rua} onChange={(t: string) => setAddr((p) => ({ ...p, rua: t }))} placeholder="Ex: Rua das Flores" icon="home" fieldKey="rua" required />

                  {/* Número + Quadra */}
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <FRow label="Número" value={addr.numero} onChange={(t: string) => setAddr((p) => ({ ...p, numero: t }))} placeholder="123" fieldKey="numero" required />
                    </View>
                    <View style={{ flex: 1 }}>
                      <FRow label="Quadra" value={addr.quadra} onChange={(t: string) => setAddr((p) => ({ ...p, quadra: t }))} placeholder="Ex: 5" fieldKey="quadra" required />
                    </View>
                  </View>

                  {/* Lote + Complemento */}
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <FRow label="Lote" value={addr.lote} onChange={(t: string) => setAddr((p) => ({ ...p, lote: t }))} placeholder="Ex: 12" fieldKey="lote" />
                    </View>
                    <View style={{ flex: 2 }}>
                      <FRow label="Complemento" value={addr.complemento} onChange={(t: string) => setAddr((p) => ({ ...p, complemento: t }))} placeholder="Apto, Bloco..." fieldKey="complemento" />
                    </View>
                  </View>

                  <FRow label="Bairro" value={addr.bairro} onChange={(t: string) => setAddr((p) => ({ ...p, bairro: t }))} placeholder="Ex: Centro" icon="location-city" fieldKey="bairro" />
                  <FRow label="Cidade / Estado" value={addr.cidade} onChange={(t: string) => setAddr((p) => ({ ...p, cidade: t }))} placeholder="Ex: Goiânia/GO" icon="place" fieldKey="cidade" required />
                </View>
              )}
              </>
              )}
            </>
          )}

          {/* ─── ETAPA 2: PAGAMENTO ─── */}
          {step === 'payment' && (
            <View style={s.section}>
              <Text style={s.sectionTitle}>Forma de pagamento</Text>
              {PAYMENT_METHODS.map((pm) => (
                <TouchableOpacity
                  key={pm.id}
                  style={[s.payCard, paymentMethod === pm.id && { borderColor: pm.color, borderWidth: 2 }]}
                  onPress={() => setPaymentMethod(pm.id)}
                  activeOpacity={0.8}
                >
                  <View style={[s.payIconWrap, { backgroundColor: pm.color + '18' }]}>
                    <MaterialIcons name={pm.icon as any} size={24} color={pm.color} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[s.payLabel, paymentMethod === pm.id && { color: pm.color }]}>{pm.label}</Text>
                    <Text style={s.paySub}>{pm.sub}</Text>
                  </View>
                  <View style={[s.radio, paymentMethod === pm.id && { borderColor: pm.color }]}>
                    {paymentMethod === pm.id && <View style={[s.radioDot, { backgroundColor: pm.color }]} />}
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* ─── ETAPA 3: REVISÃO ─── */}
          {step === 'review' && (
            <>
              <View style={s.section}>
                <Text style={s.sectionTitle}>Itens</Text>
                <Text style={s.sectionSub}>{restaurantName}</Text>
                {items.map(({ product, quantity }) => (
                  <View key={product.id + (product.customization_key || '')} style={s.orderItem}>
                    <Text style={s.orderItemQty}>{quantity}x</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={s.orderItemName} numberOfLines={1}>{product.name}</Text>
                      {product.customizations ? <Text style={s.orderItemSub} numberOfLines={1}>{product.customizations}</Text> : null}
                    </View>
                    <Text style={s.orderItemPrice}>R$ {(product.price * quantity).toFixed(2)}</Text>
                  </View>
                ))}
              </View>

              <View style={s.section}>
                <Text style={s.sectionTitle}>Endereço de entrega</Text>
                <View style={s.reviewRow}>
                  <MaterialIcons name="location-on" size={16} color={Colors.primary} />
                  <Text style={s.reviewVal}>
                    {(prevAddresses.length > 0 && selectedPrev !== null)
                      ? prevAddresses[selectedPrev]
                      : composeAddress(addr)}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setStep('address')} style={s.editAddrBtn}>
                  <MaterialIcons name="edit" size={14} color={Colors.primary} />
                  <Text style={s.editAddrText}>Editar endereço</Text>
                </TouchableOpacity>
              </View>

              <View style={s.section}>
                <Text style={s.sectionTitle}>Pagamento</Text>
                <View style={s.reviewRow}>
                  <MaterialIcons name={PAYMENT_METHODS.find((p) => p.id === paymentMethod)?.icon as any} size={16} color={Colors.primary} />
                  <Text style={s.reviewVal}>{PAYMENT_METHODS.find((p) => p.id === paymentMethod)?.label}</Text>
                </View>
              </View>

              <View style={[s.section, { gap: 10 }]}>
                <Text style={s.sectionTitle}>Resumo</Text>
                <View style={s.sumRow}><Text style={s.sumLabel}>Subtotal</Text><Text style={s.sumVal}>R$ {fmtBRL(subtotal)}</Text></View>
                <View style={s.sumRow}>
                  <Text style={s.sumLabel}>Entrega</Text>
                  {deliveryFee === 0
                    ? <Text style={[s.sumVal, { color: Colors.success }]}>Grátis</Text>
                    : <Text style={s.sumVal}>R$ {fmtBRL(deliveryFee)}</Text>
                  }
                </View>
                <View style={s.sumRow}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Text style={s.sumLabel}>Taxa de serviço</Text>
                    <View style={{ backgroundColor: Colors.primaryBg, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 }}>
                      <Text style={{ fontSize: 10, fontFamily: Fonts.bold, color: Colors.primary }}>5%</Text>
                    </View>
                  </View>
                  <Text style={s.sumVal}>R$ {fmtBRL(serviceFee)}</Text>
                </View>
                <View style={[s.sumRow, { borderTopWidth: 1, borderTopColor: Colors.border, paddingTop: 10 }]}>
                  <Text style={s.totalLabel}>Total</Text>
                  <Text style={s.totalVal}>R$ {fmtBRL(total)}</Text>
                </View>
              </View>
            </>
          )}
        </ScrollView>

        <View style={[s.footer, { paddingBottom: insets.bottom + 16 }]}>
          {step !== 'review' ? (
            <TouchableOpacity style={s.nextBtn} onPress={handleNext} activeOpacity={0.9}>
              <Text style={s.nextBtnText}>Continuar</Text>
              <MaterialIcons name="arrow-forward" size={20} color="#fff" />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={s.confirmBtn} onPress={handleConfirm} disabled={submitting} activeOpacity={0.9}>
              {submitting ? <ActivityIndicator color="#fff" size="small" /> : (
                <>
                  <MaterialIcons name="check-circle" size={22} color="#fff" />
                  <View>
                    <Text style={s.confirmText}>Confirmar pedido</Text>
                    <Text style={s.confirmSub}>R$ {total.toFixed(2)} • {PAYMENT_METHODS.find((p) => p.id === paymentMethod)?.label}</Text>
                  </View>
                </>
              )}
            </TouchableOpacity>
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  container:    { flex: 1, backgroundColor: Colors.surface },
  header:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 14, paddingTop: 8 },
  headerTitle:  { fontSize: 18, fontFamily: Fonts.bold, color: '#fff' },
  stepsRow:     { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 40, marginBottom: 8 },
  stepDot:      { width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.25)', alignItems: 'center', justifyContent: 'center' },
  stepDotActive:{ backgroundColor: '#fff' },
  stepDotText:  { fontSize: 13, fontFamily: Fonts.bold, color: 'rgba(255,255,255,0.7)' },
  stepLine:     { flex: 1, height: 2, backgroundColor: 'rgba(255,255,255,0.25)', marginHorizontal: 4 },
  stepLineActive:{ backgroundColor: '#fff' },
  stepLabel:    { textAlign: 'center', fontSize: 13, fontFamily: Fonts.semiBold, color: 'rgba(255,255,255,0.85)', marginBottom: 14 },
  section:      { backgroundColor: '#fff', borderRadius: Radius.lg, padding: 16, gap: 12, ...Shadow.sm },
  sectionTitle: { fontSize: 13, fontFamily: Fonts.bold, color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5 },
  sectionHint:  { fontSize: 12, fontFamily: Fonts.regular, color: Colors.textLight, marginTop: -8 },
  sectionSub:   { fontSize: 14, fontFamily: Fonts.semiBold, color: Colors.primary, marginTop: -4 },
  fieldGroup:   { gap: 5 },
  fieldLabel:   { fontSize: 13, fontFamily: Fonts.semiBold, color: Colors.text },
  fieldRow:     { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: Colors.surface, borderRadius: Radius.md, paddingHorizontal: 12, height: 48, borderWidth: 1, borderColor: Colors.border },
  fieldRowErr:  { borderColor: Colors.error },
  fieldInput:   { flex: 1, fontSize: 14, fontFamily: Fonts.regular, color: Colors.text },
  fieldHint:    { fontSize: 11, fontFamily: Fonts.regular, color: Colors.textLight },
  fieldErr:     { fontSize: 11, fontFamily: Fonts.regular, color: Colors.error },
  payCard:      { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: Radius.md, borderWidth: 1.5, borderColor: Colors.border },
  payIconWrap:  { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  payLabel:     { fontSize: 15, fontFamily: Fonts.bold, color: Colors.text },
  paySub:       { fontSize: 12, fontFamily: Fonts.regular, color: Colors.textSecondary },
  radio:        { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' },
  radioDot:     { width: 10, height: 10, borderRadius: 5 },
  orderItem:    { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  orderItemQty: { fontSize: 14, fontFamily: Fonts.bold, color: Colors.primary, minWidth: 26, paddingTop: 1 },
  orderItemName:{ fontSize: 14, fontFamily: Fonts.regular, color: Colors.text },
  orderItemSub: { fontSize: 12, fontFamily: Fonts.regular, color: Colors.textSecondary, marginTop: 1 },
  orderItemPrice:{ fontSize: 14, fontFamily: Fonts.semiBold, color: Colors.text },
  reviewRow:    { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  reviewVal:    { flex: 1, fontSize: 14, fontFamily: Fonts.regular, color: Colors.text, lineHeight: 20 },
  editAddrBtn:  { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  editAddrText: { fontSize: 13, fontFamily: Fonts.semiBold, color: Colors.primary },
  savedAddrCard:  { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: Colors.primary + '0C', borderRadius: Radius.md, padding: 14, borderWidth: 1, borderColor: Colors.primary + '30' },
  savedAddrIcon:  { width: 36, height: 36, borderRadius: 10, backgroundColor: Colors.primary + '18', alignItems: 'center', justifyContent: 'center' },
  savedAddrText:  { fontSize: 14, fontFamily: Fonts.regular, color: Colors.text, lineHeight: 20, flex: 1 },
  changeAddrBtn:  { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6, paddingVertical: 4 },
  changeAddrText: { fontSize: 13, fontFamily: Fonts.semiBold, color: Colors.primary },
  miniEditBox:    { backgroundColor: Colors.surface, borderRadius: Radius.md, padding: 14, gap: 10, borderWidth: 1, borderColor: Colors.border, marginTop: 2 },
  miniEditTitle:  { fontSize: 12, fontFamily: Fonts.bold, color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 2 },
  miniSaveBtn:    { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: Colors.primary, borderRadius: Radius.md, paddingVertical: 11 },
  miniSaveText:   { fontSize: 14, fontFamily: Fonts.bold, color: '#fff' },
  miniCancelBtn:  { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: Colors.border, borderRadius: Radius.md, paddingVertical: 11 },
  miniCancelText: { fontSize: 14, fontFamily: Fonts.semiBold, color: Colors.textSecondary },
  sumRow:       { flexDirection: 'row', justifyContent: 'space-between' },
  sumLabel:     { fontSize: 14, fontFamily: Fonts.regular, color: Colors.textSecondary },
  sumVal:       { fontSize: 14, fontFamily: Fonts.semiBold, color: Colors.text },
  totalLabel:   { fontSize: 17, fontFamily: Fonts.bold, color: Colors.text },
  totalVal:     { fontSize: 20, fontFamily: Fonts.bold, color: Colors.primary },
  footer:       { backgroundColor: '#fff', paddingHorizontal: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: Colors.border },
  nextBtn:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: Colors.primary, borderRadius: Radius.lg, paddingVertical: 16, ...Shadow.md },
  nextBtnText:  { fontSize: 16, fontFamily: Fonts.bold, color: '#fff' },
  confirmBtn:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: Colors.primary, borderRadius: Radius.lg, paddingVertical: 16, paddingHorizontal: 20, ...Shadow.md },
  prevAddrCard:     { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: Radius.md, borderWidth: 1.5, borderColor: Colors.border, backgroundColor: '#fff' },
  prevAddrCardActive:{ borderColor: Colors.primary, backgroundColor: Colors.primary + '06' },
  prevRadio:        { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' },
  prevRadioActive:  { borderColor: Colors.primary },
  prevRadioDot:     { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.primary },
  prevAddrText:     { fontSize: 13, fontFamily: Fonts.regular, color: Colors.textSecondary, lineHeight: 18 },
  prevAddrSub:      { fontSize: 11, fontFamily: Fonts.semiBold, color: Colors.primary, marginTop: 2 },
  confirmText:  { fontSize: 16, fontFamily: Fonts.bold, color: '#fff' },
  confirmSub:   { fontSize: 12, fontFamily: Fonts.regular, color: 'rgba(255,255,255,0.85)' },
});
