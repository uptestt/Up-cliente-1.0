import { useEffect, useRef, useState } from 'react';
import {
  View, StyleSheet, Animated, Dimensions, StatusBar, Image,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Redirect } from 'expo-router';
import { useAuth } from '../hooks/useAuth';
import { LinearGradient } from 'expo-linear-gradient';

const LOGO       = require('../assets/images/logo-up.png');
const { width }  = Dimensions.get('window');
const LOGO_SIZE  = 130;
const SPLASH_MIN = 6000; // 6 segundos

// ── Vapor subindo ──────────────────────────────────────────
function SteamWisp({ delay, duration, height: h = 70 }: {
  delay: number; duration: number; height?: number;
}) {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = () => {
      anim.setValue(0);
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(anim, { toValue: 1, duration, useNativeDriver: true }),
      ]).start(loop);
    };
    loop();
    return () => anim.stopAnimation();
  }, []);
  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [0, -h] });
  const opacity    = anim.interpolate({ inputRange: [0, 0.12, 0.55, 1], outputRange: [0, 0.8, 0.5, 0] });
  return <Animated.View style={[s.wisp, { transform: [{ translateY }], opacity }]} />;
}

// ── Anel de onda (ripple) que expande e some ───────────────
function RippleRing({ delay, size }: { delay: number; size: number }) {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = () => {
      anim.setValue(0);
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(anim, { toValue: 1, duration: 3200, useNativeDriver: true }),
        Animated.delay(2600),
      ]).start(loop);
    };
    loop();
    return () => anim.stopAnimation();
  }, []);
  const scale   = anim.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] });
  const opacity = anim.interpolate({ inputRange: [0, 0.15, 0.7, 1], outputRange: [0, 0.45, 0.1, 0] });
  return (
    <Animated.View style={[
      s.ripple,
      { width: size, height: size, borderRadius: size / 2 },
      { opacity, transform: [{ scale }] },
    ]} />
  );
}

// ── Tela principal ─────────────────────────────────────────
export default function SplashScreen() {
  const { user, loading } = useAuth();

  const fadeAnim     = useRef(new Animated.Value(1)).current;
  const logoScale    = useRef(new Animated.Value(0.25)).current;
  const logoOpacity  = useRef(new Animated.Value(0)).current;
  const pulseAnim    = useRef(new Animated.Value(1)).current;
  const ringScale    = useRef(new Animated.Value(0.5)).current;
  const ringOpacity  = useRef(new Animated.Value(0)).current;
  const plateScale   = useRef(new Animated.Value(0.4)).current;
  const plateOpacity = useRef(new Animated.Value(0)).current;

  const [animReady,   setAnimReady]   = useState(false);
  const [minReady,    setMinReady]    = useState(false);
  const [authReady,   setAuthReady]   = useState(false);
  const [destination, setDestination] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setMinReady(true), SPLASH_MIN);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!loading) setAuthReady(true);
  }, [loading]);

  // Sequência de entrada + loops contínuos
  useEffect(() => {
    Animated.sequence([
      Animated.delay(300),
      // 1. Logo sobe com spring
      Animated.parallel([
        Animated.spring(logoScale,   { toValue: 1,  tension: 50, friction: 7, useNativeDriver: true }),
        Animated.timing(logoOpacity, { toValue: 1,  duration: 600, useNativeDriver: true }),
      ]),
      Animated.delay(250),
      // 2. Anel interno expande
      Animated.parallel([
        Animated.spring(ringScale,   { toValue: 1,    tension: 40, friction: 8, useNativeDriver: true }),
        Animated.timing(ringOpacity, { toValue: 0.30, duration: 500, useNativeDriver: true }),
      ]),
      Animated.delay(200),
      // 3. Prato de fundo (marca d'água) entra suavemente
      Animated.parallel([
        Animated.spring(plateScale,   { toValue: 1,    tension: 35, friction: 9, useNativeDriver: true }),
        Animated.timing(plateOpacity, { toValue: 0.13, duration: 700, useNativeDriver: true }),
      ]),
    ]).start(() => {
      setAnimReady(true);
      // Pulso suave no logo
      Animated.loop(Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.06, duration: 1400, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1.00, duration: 1400, useNativeDriver: true }),
      ])).start();
      // Anel respira
      Animated.loop(Animated.sequence([
        Animated.timing(ringOpacity, { toValue: 0.10, duration: 1600, useNativeDriver: true }),
        Animated.timing(ringOpacity, { toValue: 0.30, duration: 1600, useNativeDriver: true }),
      ])).start();
    });
  }, []);

  // Quando pronto → fade + Redirect
  useEffect(() => {
    if (!minReady || !authReady) return;
    Animated.timing(fadeAnim, { toValue: 0, duration: 800, useNativeDriver: true })
      .start(() => setDestination(user ? '/(tabs)' : '/login'));
  }, [minReady, authReady, user]);

  if (destination) return <Redirect href={destination as any} />;

  return (
    <Animated.View style={[s.root, { opacity: fadeAnim }]}>
      <StatusBar barStyle="light-content" backgroundColor="#C94E00" />
      <LinearGradient
        colors={['#C94E00', '#E86200', '#FF8C2A']}
        style={StyleSheet.absoluteFill}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
      />

      {/* Marca d'água */}
      <Animated.View style={[
        s.plateBg,
        { opacity: plateOpacity, transform: [{ scale: plateScale }] },
      ]}>
        <MaterialIcons name="dinner-dining" size={width * 0.9} color="white" />
      </Animated.View>

      {/* Ondas de ripple (aparecem depois das entradas) */}
      {animReady && (
        <>
          <RippleRing delay={400}  size={LOGO_SIZE + 120} />
          <RippleRing delay={2000} size={LOGO_SIZE + 180} />
          <RippleRing delay={4000} size={LOGO_SIZE + 240} />
        </>
      )}

      {/* Vapor subindo */}
      {animReady && (
        <View style={s.steamWrap}>
          <SteamWisp delay={0}    duration={2500} height={85} />
          <SteamWisp delay={700}  duration={3000} height={100} />
          <SteamWisp delay={1300} duration={2300} height={72} />
        </View>
      )}

      {/* Logo central */}
      <View style={s.logoArea}>
        <Animated.View style={[
          s.ring,
          { opacity: ringOpacity, transform: [{ scale: ringScale }] },
        ]} />
        <Animated.Image
          source={LOGO}
          style={[
            s.logo,
            {
              opacity: logoOpacity,
              transform: [{ scale: Animated.multiply(logoScale, pulseAnim) }],
            },
          ]}
          resizeMode="cover"
        />
      </View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  plateBg: {
    position: 'absolute',
    bottom: -width * 0.2,
    right:  -width * 0.2,
  },

  steamWrap: {
    position: 'absolute',
    flexDirection: 'row',
    gap: 16,
    bottom: '54%',
    alignSelf: 'center',
  },
  wisp: {
    width: 10, height: 10, borderRadius: 5,
    backgroundColor: 'rgba(255,255,255,0.8)',
  },

  ripple: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.6)',
  },

  logoArea: { alignItems: 'center', justifyContent: 'center' },
  ring: {
    position: 'absolute',
    width: LOGO_SIZE + 40,
    height: LOGO_SIZE + 40,
    borderRadius: (LOGO_SIZE + 40) / 2,
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  logo: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    borderRadius: LOGO_SIZE / 2,
  },
});
