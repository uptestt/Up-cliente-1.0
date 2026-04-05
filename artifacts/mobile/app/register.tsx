import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, Pressable, ActivityIndicator,
  ScrollView, Alert, Image,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useAuth } from '../hooks/useAuth';
import { Colors, Radius, FontSize, Shadow, Fonts } from '../constants/theme';
import { fetchAddressByCep, formatCep, formatPhone } from '../services/cepService';

const LOGO = require('../assets/images/logo-up.png');

// ── Field fora do componente para evitar recriação a cada render ──────────────
interface FieldProps {
  label: string;
  value: string;
  setter: (v: string) => void;
  placeholder: string;
  icon?: string;
  fieldKey: string;
  kbd?: string;
  secure?: boolean;
  editable?: boolean;
  errors: Record<string, string>;
  clearErr: (key: string) => void;
  showPassword?: boolean;
  onTogglePassword?: () => void;
}

const Field = ({
  label, value, setter, placeholder, icon, fieldKey,
  kbd = 'default', secure = false, editable = true,
  errors, clearErr, showPassword, onTogglePassword,
}: FieldProps) => (
  <View style={styles.fieldGroup}>
    <Text style={styles.label}>{label}</Text>
    <View style={[styles.inputRow, errors[fieldKey] ? styles.inputError : null, !editable && { backgroundColor: '#F5F5F5' }]}>
      {icon && <MaterialIcons name={icon as any} size={17} color={Colors.textLight} style={styles.inputIcon} />}
      <TextInput
        style={[styles.input, !editable && { color: Colors.textSecondary }]}
        placeholder={placeholder}
        placeholderTextColor={Colors.textLight}
        value={value}
        onChangeText={(t) => { setter(t); clearErr(fieldKey); }}
        secureTextEntry={!!secure && !showPassword}
        keyboardType={kbd as any}
        autoCapitalize={kbd === 'email-address' ? 'none' : 'sentences'}
        autoCorrect={false}
        editable={editable}
        blurOnSubmit={false}
      />
      {secure && onTogglePassword && (
        <Pressable onPress={onTogglePassword} hitSlop={12}>
          <MaterialIcons name={showPassword ? 'visibility' : 'visibility-off'} size={18} color={Colors.textLight} />
        </Pressable>
      )}
    </View>
    {errors[fieldKey] ? <Text style={styles.errorText}>{errors[fieldKey]}</Text> : null}
  </View>
);

// ─────────────────────────────────────────────────────────────────────────────

export default function RegisterScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { signUp } = useAuth();

  const [name,            setName]            = useState('');
  const [email,           setEmail]           = useState('');
  const [phone,           setPhone]           = useState('');
  const [password,        setPassword]        = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword,    setShowPassword]    = useState(false);

  const [cep,          setCep]          = useState('');
  const [street,       setStreet]       = useState('');
  const [number,       setNumber]       = useState('');
  const [quadra,       setQuadra]       = useState('');
  const [lote,         setLote]         = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [city,         setCity]         = useState('');
  const [state,        setState]        = useState('');
  const [cepManual,    setCepManual]    = useState(false);
  const [cepLoading,   setCepLoading]   = useState(false);

  const [loading, setLoading] = useState(false);
  const [errors,  setErrors]  = useState<Record<string, string>>({});

  const clearErr = (key: string) => setErrors((e) => ({ ...e, [key]: undefined as any }));
  const togglePassword = () => setShowPassword(v => !v);

  const handleCepChange = async (value: string) => {
    const formatted = formatCep(value);
    setCep(formatted);
    const digits = formatted.replace(/\D/g, '');
    if (digits.length === 8) {
      setCepLoading(true);
      const data = await fetchAddressByCep(digits);
      setCepLoading(false);
      if (data.found) {
        setStreet(data.street);
        setNeighborhood(data.neighborhood);
        setCity(data.city);
        setState(data.state);
        setCepManual(false);
      } else {
        setCepManual(true);
        Alert.alert('CEP não encontrado', 'Preencha o endereço manualmente.');
      }
    } else {
      if (cepManual) setCepManual(false);
    }
  };

  const validate = () => {
    const e: Record<string, string> = {};
    if (!name.trim())          e.name    = 'Nome obrigatório';
    if (!email.trim())         e.email   = 'Email obrigatório';
    else if (!email.includes('@')) e.email = 'Email inválido';
    const phoneDigits = phone.replace(/\D/g, '');
    if (!phoneDigits)          e.phone   = 'Telefone obrigatório';
    else if (phoneDigits.length < 10) e.phone = 'Telefone inválido';
    if (!password)             e.password = 'Senha obrigatória';
    else if (password.length < 6) e.password = 'Mínimo 6 caracteres';
    if (password !== confirmPassword) e.confirmPassword = 'Senhas não coincidem';
    const cepDigits = cep.replace(/\D/g, '');
    if (!cepDigits)            e.cep    = 'CEP obrigatório';
    else if (cepDigits.length !== 8) e.cep = 'CEP inválido';
    if (!street.trim())        e.street  = 'Rua obrigatória';
    if (!number.trim())        e.number  = 'Número obrigatório';
    if (!quadra.trim())        e.quadra  = 'Quadra obrigatória';
    if (!lote.trim())          e.lote    = 'Lote obrigatório';
    if (!city.trim())          e.city    = 'Cidade obrigatória';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleRegister = async () => {
    if (!validate()) return;
    setLoading(true);
    const fullAddress = [
      street,
      `nº ${number}`,
      `Quadra ${quadra}`,
      `Lote ${lote}`,
      neighborhood,
      `${city}${state ? '/' + state : ''}`,
      `CEP ${cep}`,
    ].filter(Boolean).join(', ');

    const { error } = await signUp(
      email.trim(), password, name.trim(),
      phone.replace(/\D/g, ''),
      fullAddress,
      { street, number, neighborhood, city, state, cep },
    );
    setLoading(false);
    if (error) {
      Alert.alert('Erro ao criar conta', error);
    } else {
      Alert.alert('Conta criada!', 'Verifique seu email para confirmar o cadastro.', [
        { text: 'OK', onPress: () => router.replace('/login') },
      ]);
    }
  };

  const fieldProps = { errors, clearErr, showPassword, onTogglePassword: togglePassword };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView
        style={{ flex: 1, backgroundColor: Colors.primary }}
        contentContainerStyle={{ flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <MaterialIcons name="arrow-back" size={24} color="#fff" />
          </TouchableOpacity>
          <Image source={LOGO} style={styles.logo} resizeMode="contain" />
          <Text style={styles.appName}>Criar conta</Text>
          <Text style={styles.tagline}>Junte-se e peça com facilidade</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Dados pessoais</Text>

          <Field label="Nome completo *" value={name} setter={setName} placeholder="Seu nome" icon="person" fieldKey="name" {...fieldProps} />
          <Field label="Email *" value={email} setter={setEmail} placeholder="seu@email.com" icon="email" fieldKey="email" kbd="email-address" {...fieldProps} />

          {/* Telefone */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Telefone / WhatsApp *</Text>
            <View style={[styles.inputRow, errors.phone ? styles.inputError : null]}>
              <MaterialIcons name="phone" size={17} color={Colors.textLight} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="(00) 00000-0000"
                placeholderTextColor={Colors.textLight}
                value={phone}
                onChangeText={(t) => { setPhone(formatPhone(t)); clearErr('phone'); }}
                keyboardType="phone-pad"
                blurOnSubmit={false}
              />
            </View>
            {errors.phone ? <Text style={styles.errorText}>{errors.phone}</Text> : null}
          </View>

          <Field label="Senha *" value={password} setter={setPassword} placeholder="••••••••" icon="lock" fieldKey="password" secure {...fieldProps} />
          <Field label="Confirmar senha *" value={confirmPassword} setter={setConfirmPassword} placeholder="••••••••" icon="lock-outline" fieldKey="confirmPassword" secure {...fieldProps} />

          <View style={styles.divider}><Text style={styles.dividerText}>Endereço de entrega</Text></View>

          {/* CEP */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>CEP *</Text>
            <View style={[styles.inputRow, errors.cep ? styles.inputError : null]}>
              <MaterialIcons name="location-on" size={17} color={Colors.textLight} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="00000-000"
                placeholderTextColor={Colors.textLight}
                value={cep}
                onChangeText={handleCepChange}
                keyboardType="numeric"
                maxLength={9}
                blurOnSubmit={false}
              />
              {cepLoading ? <ActivityIndicator size="small" color={Colors.primary} /> : null}
            </View>
            {errors.cep ? <Text style={styles.errorText}>{errors.cep}</Text> : null}
            {cepManual && <Text style={{ fontSize: 11, color: Colors.warning, marginTop: 3 }}>CEP não encontrado — preencha manualmente</Text>}
          </View>

          <Field label="Rua / Logradouro *" value={street} setter={setStreet} placeholder="Rua das Flores" icon="signpost" fieldKey="street" editable={cepManual || !street} {...fieldProps} />

          {/* Número + Quadra */}
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Número *</Text>
              <View style={[styles.inputRow, errors.number ? styles.inputError : null]}>
                <TextInput
                  style={[styles.input, { paddingLeft: 4 }]}
                  placeholder="123"
                  placeholderTextColor={Colors.textLight}
                  value={number}
                  onChangeText={(t) => { setNumber(t); clearErr('number'); }}
                  keyboardType="default"
                  blurOnSubmit={false}
                />
              </View>
              {errors.number ? <Text style={styles.errorText}>{errors.number}</Text> : null}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Quadra *</Text>
              <View style={[styles.inputRow, errors.quadra ? styles.inputError : null]}>
                <TextInput
                  style={[styles.input, { paddingLeft: 4 }]}
                  placeholder="Ex: 5"
                  placeholderTextColor={Colors.textLight}
                  value={quadra}
                  onChangeText={(t) => { setQuadra(t); clearErr('quadra'); }}
                  keyboardType="default"
                  blurOnSubmit={false}
                />
              </View>
              {errors.quadra ? <Text style={styles.errorText}>{errors.quadra}</Text> : null}
            </View>
          </View>

          {/* Lote + Bairro */}
          <View style={{ flexDirection: 'row', gap: 12, marginTop: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Lote *</Text>
              <View style={[styles.inputRow, errors.lote ? styles.inputError : null]}>
                <TextInput
                  style={[styles.input, { paddingLeft: 4 }]}
                  placeholder="Ex: 12"
                  placeholderTextColor={Colors.textLight}
                  value={lote}
                  onChangeText={(t) => { setLote(t); clearErr('lote'); }}
                  keyboardType="default"
                  blurOnSubmit={false}
                />
              </View>
              {errors.lote ? <Text style={styles.errorText}>{errors.lote}</Text> : null}
            </View>
            <View style={{ flex: 1.5 }}>
              <Field label="Bairro" value={neighborhood} setter={setNeighborhood} placeholder="Centro" icon="map" fieldKey="neighborhood" editable={cepManual || !neighborhood} {...fieldProps} />
            </View>
          </View>

          {/* Cidade + Estado */}
          <View style={{ flexDirection: 'row', gap: 12, marginTop: 4 }}>
            <View style={{ flex: 0.7 }}>
              <Field label="Cidade *" value={city} setter={setCity} placeholder="Goiânia" icon="location-city" fieldKey="city" editable={cepManual || !city} {...fieldProps} />
            </View>
            <View style={{ flex: 0.3 }}>
              <Text style={styles.label}>Estado</Text>
              <View style={styles.inputRow}>
                <TextInput
                  style={[styles.input, { paddingLeft: 4 }]}
                  placeholder="GO"
                  placeholderTextColor={Colors.textLight}
                  value={state}
                  onChangeText={setState}
                  autoCapitalize="characters"
                  maxLength={2}
                  editable={cepManual || !state}
                />
              </View>
            </View>
          </View>

          <TouchableOpacity style={styles.registerBtn} onPress={handleRegister} disabled={loading} activeOpacity={0.85}>
            {loading ? <ActivityIndicator color="#fff" /> : (
              <>
                <MaterialIcons name="check-circle" size={20} color="#fff" />
                <Text style={styles.registerBtnText}>CRIAR CONTA</Text>
              </>
            )}
          </TouchableOpacity>

          <View style={styles.loginRow}>
            <Text style={styles.loginHint}>Já tem conta? </Text>
            <TouchableOpacity onPress={() => router.replace('/login')}>
              <Text style={styles.loginLink}>Entrar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  header:      { alignItems: 'center', gap: 4, paddingHorizontal: 24, paddingBottom: 20 },
  backBtn:     { alignSelf: 'flex-start', padding: 8 },
  logo:        { width: 90, height: 90 },
  appName:     { fontSize: 22, fontFamily: Fonts.extraBold, color: '#FFFFFF' },
  tagline:     { fontSize: 13, fontFamily: Fonts.regular, color: 'rgba(255,255,255,0.82)', textAlign: 'center' },
  card:        { backgroundColor: '#FAFAF8', borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingHorizontal: 20, paddingTop: 24, paddingBottom: 40, flex: 1 },
  cardTitle:   { fontSize: 20, fontFamily: Fonts.bold, color: '#1A1A1A', marginBottom: 16 },
  fieldGroup:  { marginBottom: 14 },
  label:       { fontSize: 13, fontFamily: Fonts.semiBold, color: '#444444', marginBottom: 6 },
  inputRow:    { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: Radius.md, borderWidth: 1, borderColor: '#E8E8E8', paddingHorizontal: 12, height: 48 },
  inputError:  { borderColor: Colors.error },
  inputIcon:   { marginRight: 8 },
  input:       { flex: 1, fontSize: FontSize.base, fontFamily: Fonts.regular, color: '#1A1A1A' },
  errorText:   { fontSize: 12, fontFamily: Fonts.regular, color: Colors.error, marginTop: 3 },
  divider:     { borderTopWidth: 1, borderTopColor: Colors.border, marginVertical: 16, alignItems: 'center' },
  dividerText: { backgroundColor: '#FAFAF8', paddingHorizontal: 12, marginTop: -10, fontSize: 13, fontFamily: Fonts.bold, color: Colors.primary },
  registerBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: Colors.primary, borderRadius: Radius.md, height: 56, marginTop: 16, marginBottom: 20, ...Shadow.md },
  registerBtnText: { fontSize: 15, fontFamily: Fonts.extraBold, color: '#FFFFFF', letterSpacing: 1.2 },
  loginRow:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  loginHint:   { fontSize: FontSize.base, fontFamily: Fonts.regular, color: '#888888' },
  loginLink:   { fontSize: FontSize.base, fontFamily: Fonts.bold, color: Colors.primary },
});
