import React, { useState, useRef, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, Pressable, ActivityIndicator,
  Dimensions, Animated, StatusBar, Keyboard, TouchableWithoutFeedback,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../hooks/useAuth';
import { Fonts } from '../constants/theme';
import { Image } from 'expo-image';
import { setLoginAnimating } from '../utils/loginAnimation';

const LOGO    = require('../assets/images/logo-up.png');
const PRIMARY = '#FF6B00';
const { height: H } = Dimensions.get('window');
const TOP_H   = H * 0.42;

// Posição Y da logo dentro do topZone (centro do topZone, ajustado pelo centro da logo)
const LOGO_IN_ZONE_Y  = TOP_H * 0.5 - 44;
// Posição Y da logo no centro da tela
const LOGO_CENTER_Y   = H * 0.5 - 44;

export default function LoginScreen() {
  const router  = useRouter();
  const insets  = useSafeAreaInsets();
  const { signIn } = useAuth();

  const [email,        setEmail]        = useState('');
  const [password,     setPassword]     = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading,      setLoading]      = useState(false);
  const [errorMsg,     setErrorMsg]     = useState('');
  const [animActive,   setAnimActive]   = useState(false);

  // ── Entrada ──────────────────────────────────────────────
  const logoScale   = useRef(new Animated.Value(0.7)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const cardY       = useRef(new Animated.Value(40)).current;

  // ── Saída (sucesso) ───────────────────────────────────────
  const cardExitY    = useRef(new Animated.Value(0)).current;   // card desce
  const realLogoOp   = useRef(new Animated.Value(1)).current;   // logo real some
  const animLogoOp   = useRef(new Animated.Value(0)).current;   // logo animada aparece
  const animLogoY    = useRef(new Animated.Value(LOGO_IN_ZONE_Y)).current; // posição Y absoluta
  const animLogoSc   = useRef(new Animated.Value(1)).current;   // escala (pulso)

  useEffect(() => {
    Animated.parallel([
      Animated.spring(logoScale,   { toValue: 1, tension: 60, friction: 8,  useNativeDriver: false }),
      Animated.timing(logoOpacity, { toValue: 1, duration: 400,             useNativeDriver: false }),
      Animated.spring(cardY,       { toValue: 0, tension: 50, friction: 10, useNativeDriver: false }),
    ]).start();
  }, []);

  const playSuccessAnimation = () => {
    setAnimActive(true);

    // Fase 1: card sai + logo real some + logo animada aparece no lugar certo
    Animated.parallel([
      Animated.timing(cardExitY,  { toValue: H, duration: 600, useNativeDriver: false }),
      Animated.timing(realLogoOp, { toValue: 0, duration: 250, useNativeDriver: false }),
      Animated.timing(animLogoOp, { toValue: 1, duration: 300, useNativeDriver: false }),
    ]).start(() => {

      // Fase 2: logo desce do topZone até o centro da tela
      Animated.timing(animLogoY, {
        toValue: LOGO_CENTER_Y,
        duration: 600,
        useNativeDriver: false,
      }).start(() => {

        // Fase 3: pulso — parece "iniciar o app"
        Animated.sequence([
          Animated.timing(animLogoSc, { toValue: 1.25, duration: 250, useNativeDriver: false }),
          Animated.timing(animLogoSc, { toValue: 0.85, duration: 200, useNativeDriver: false }),
          Animated.timing(animLogoSc, { toValue: 1.1,  duration: 200, useNativeDriver: false }),
          Animated.timing(animLogoSc, { toValue: 1.0,  duration: 160, useNativeDriver: false }),
        ]).start(() => {

          // Fase 4: logo sobe e sai → só fundo laranja → entra no app
          Animated.sequence([
            Animated.delay(350),
            Animated.timing(animLogoY, { toValue: -H, duration: 620, useNativeDriver: false }),
          ]).start(() => {
            setLoginAnimating(false);
            router.replace('/(tabs)');
          });
        });
      });
    });
  };

  const handleLogin = async () => {
    setErrorMsg('');
    if (!email.trim() || !password) {
      setErrorMsg('Preencha e-mail e senha para continuar.');
      return;
    }
    setLoading(true);
    setLoginAnimating(true); // seta ANTES do signIn para bloquear o NavigationGuard

    const { error } = await signIn(email.trim(), password);
    setLoading(false);

    if (error) {
      setLoginAnimating(false);
      setErrorMsg(error);
      return;
    }

    playSuccessAnimation();
  };

  return (
    <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
    <View style={s.root}>
      <StatusBar barStyle="light-content" backgroundColor="#C94E00" />

      {/* Fundo laranja FIXO — nunca se move */}
      <LinearGradient
        colors={['#C94E00', '#E86200', '#FF8C2A']}
        style={StyleSheet.absoluteFill}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        pointerEvents="none"
      />
      <View style={s.bgCircle1} pointerEvents="none" />
      <View style={s.bgCircle2} pointerEvents="none" />

      {/* ── Zona superior (logo real) ──────────────────────── */}
      <View style={[s.topZone, { paddingTop: insets.top + 20 }]}>
        <Animated.View style={[s.logoWrap, {
          opacity: animActive ? realLogoOp : logoOpacity,
          transform: [{ scale: logoScale }],
        }]}>
          <View style={s.logoRing} />
          <Image source={LOGO} style={s.logo} contentFit="cover" />
        </Animated.View>
      </View>

      {/* ── Card branco (desce no sucesso) ─────────────────── */}
      <KeyboardAvoidingView
        style={s.cardOuter}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Animated.View style={[s.cardAnim, {
          transform: [{ translateY: cardY }, { translateY: cardExitY }],
        }]}>
          <View style={[s.card, s.cardContent, { paddingBottom: insets.bottom + 24 }]}>
            <View style={s.handle} />
            <Text style={s.cardTitle}>Bem-vindo de volta</Text>
            <Text style={s.cardSub}>Entre na sua conta para pedir agora</Text>

            {errorMsg ? (
              <View style={s.errorBox}>
                <MaterialIcons name="error-outline" size={15} color="#B91C1C" />
                <Text style={s.errorText}>{errorMsg}</Text>
              </View>
            ) : null}

            <View style={s.fieldWrap}>
              <View style={s.fieldIcon}>
                <MaterialIcons name="email" size={18} color={PRIMARY} />
              </View>
              <TextInput
                style={s.input}
                placeholder="Seu e-mail"
                placeholderTextColor="#BDBDBD"
                value={email}
                onChangeText={(t) => { setEmail(t); setErrorMsg(''); }}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                blurOnSubmit={false}
              />
            </View>

            <View style={s.fieldWrap}>
              <View style={s.fieldIcon}>
                <MaterialIcons name="lock" size={18} color={PRIMARY} />
              </View>
              <TextInput
                style={[s.input, { flex: 1 }]}
                placeholder="Sua senha"
                placeholderTextColor="#BDBDBD"
                value={password}
                onChangeText={(t) => { setPassword(t); setErrorMsg(''); }}
                secureTextEntry={!showPassword}
                blurOnSubmit={false}
              />
              <Pressable onPress={() => setShowPassword(v => !v)} hitSlop={12} style={s.eyeBtn}>
                <MaterialIcons
                  name={showPassword ? 'visibility' : 'visibility-off'}
                  size={20}
                  color="#BDBDBD"
                />
              </Pressable>
            </View>

            <TouchableOpacity
              style={[s.loginBtn, (loading || animActive) && { opacity: 0.8 }]}
              onPress={handleLogin}
              disabled={loading || animActive}
              activeOpacity={0.88}
            >
              <LinearGradient
                colors={['#FF7A1A', PRIMARY]}
                style={s.loginGrad}
                start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
              >
                {loading
                  ? <ActivityIndicator color="#fff" />
                  : (
                    <>
                      <Text style={s.loginBtnText}>Entrar</Text>
                      <MaterialIcons name="arrow-forward" size={18} color="#fff" />
                    </>
                  )}
              </LinearGradient>
            </TouchableOpacity>

            <View style={s.divider}>
              <View style={s.divLine} />
              <Text style={s.divText}>ou</Text>
              <View style={s.divLine} />
            </View>

            <TouchableOpacity
              style={s.registerBtn}
              onPress={() => router.push('/register')}
              activeOpacity={0.8}
              disabled={animActive}
            >
              <MaterialIcons name="person-add" size={18} color={PRIMARY} />
              <Text style={s.registerText}>Criar minha conta</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      </KeyboardAvoidingView>

      {/* ── Logo animada (flutua sobre o fundo laranja) ──────── */}
      {animActive && (
        <Animated.View
          pointerEvents="none"
          style={[
            s.animLogoContainer,
            {
              opacity: animLogoOp,
              top: animLogoY,
              transform: [{ scale: animLogoSc }],
            },
          ]}
        >
          <View style={s.logoRing} />
          <Image source={LOGO} style={s.logo} contentFit="cover" />
        </Animated.View>
      )}
    </View>
    </TouchableWithoutFeedback>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#C94E00' },

  bgCircle1: {
    position: 'absolute', width: 260, height: 260, borderRadius: 130,
    backgroundColor: 'rgba(255,255,255,0.07)', top: -60, right: -60,
  },
  bgCircle2: {
    position: 'absolute', width: 180, height: 180, borderRadius: 90,
    backgroundColor: 'rgba(255,255,255,0.05)', bottom: TOP_H - 30, left: -50,
  },

  topZone: {
    height: TOP_H,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoWrap:  { alignItems: 'center', justifyContent: 'center' },
  logoRing:  {
    position: 'absolute', width: 108, height: 108, borderRadius: 54,
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  logo: { width: 88, height: 88, borderRadius: 44 },

  cardOuter: { flex: 1 },
  cardAnim:  { flex: 1 },
  card: {
    flex: 1,
    backgroundColor: '#fff',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    marginTop: -28,
  },
  cardContent: { paddingHorizontal: 24, paddingTop: 10, gap: 14 },
  handle: {
    width: 44, height: 5, borderRadius: 3,
    backgroundColor: '#E8E8E8',
    alignSelf: 'center', marginBottom: 10, marginTop: 8,
  },
  cardTitle: { fontSize: 24, fontFamily: Fonts.extraBold, color: '#1A1A1A' },
  cardSub:   { fontSize: 13, fontFamily: Fonts.regular, color: '#999', marginTop: -6 },

  errorBox: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#FEF2F2', borderRadius: 12, padding: 12,
    borderLeftWidth: 3, borderLeftColor: '#EF4444',
  },
  errorText: { flex: 1, fontSize: 13, fontFamily: Fonts.semiBold, color: '#B91C1C' },

  fieldWrap: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#F7F7F7', borderRadius: 16,
    height: 54, paddingHorizontal: 14, gap: 10,
  },
  fieldIcon: {
    width: 32, height: 32, borderRadius: 10,
    backgroundColor: `${PRIMARY}14`,
    alignItems: 'center', justifyContent: 'center',
  },
  input: {
    flex: 1, fontSize: 15, fontFamily: Fonts.regular,
    color: '#1A1A1A', height: '100%',
  },
  eyeBtn: { padding: 4 },

  loginBtn:     { borderRadius: 16, overflow: 'hidden', height: 54 },
  loginGrad:    { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  loginBtnText: { fontSize: 16, fontFamily: Fonts.bold, color: '#fff', letterSpacing: 0.3 },

  divider: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  divLine: { flex: 1, height: 1, backgroundColor: '#EEEEEE' },
  divText: { fontSize: 13, fontFamily: Fonts.regular, color: '#BDBDBD' },

  registerBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, height: 52, borderRadius: 16,
    borderWidth: 1.5, borderColor: `${PRIMARY}30`,
    backgroundColor: `${PRIMARY}08`,
  },
  registerText: { fontSize: 15, fontFamily: Fonts.bold, color: PRIMARY },

  // Logo flutuante animada
  animLogoContainer: {
    position: 'absolute',
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
  },
});
