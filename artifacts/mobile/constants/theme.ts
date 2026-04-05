export const Colors = {
  primary:       '#FF6B00',
  primaryDark:   '#C94E00',
  primaryLight:  '#FF8C33',
  primaryBg:     '#FFF4ED',

  background:    '#FFFFFF',
  surface:       '#F7F8F9',
  surfaceCard:   '#FFFFFF',
  border:        '#EEEEEE',
  borderLight:   '#F5F5F5',

  text:          '#1A1A1A',
  textSecondary: '#666666',
  textLight:     '#999999',
  textMuted:     '#BBBBBB',

  success:       '#16A34A',
  successBg:     '#F0FDF4',
  warning:       '#D97706',
  warningBg:     '#FFFBEB',
  error:         '#DC2626',
  errorBg:       '#FEF2F2',
  info:          '#2563EB',
  infoBg:        '#EFF6FF',

  white:         '#FFFFFF',
  black:         '#000000',
  overlay:       'rgba(0,0,0,0.5)',
  overlayLight:  'rgba(0,0,0,0.25)',

  tabActive:     '#FF6B00',
  tabInactive:   '#AAAAAA',

  star:          '#F59E0B',
};

export const Fonts = {
  regular:   'Nunito_400Regular',
  semiBold:  'Nunito_600SemiBold',
  bold:      'Nunito_700Bold',
  extraBold: 'Nunito_800ExtraBold',
  black:     'Nunito_900Black',
};

export const FontSize = {
  xs:   11,
  sm:   12,
  base: 14,
  md:   15,
  lg:   16,
  xl:   18,
  xxl:  20,
  xxxl: 24,
  hero: 28,
};

export const Spacing = {
  xs:   4,
  sm:   8,
  md:   12,
  lg:   16,
  xl:   20,
  xxl:  24,
  xxxl: 32,
};

export const Radius = {
  xs:   6,
  sm:   8,
  md:   12,
  lg:   16,
  xl:   20,
  xxl:  24,
  full: 999,
};

export const Shadow = {
  xs: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  sm: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  md: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 4,
  },
  lg: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.10,
    shadowRadius: 16,
    elevation: 8,
  },
};

export const Gradient = {
  primary:  ['#C94E00', '#E86200', '#FF8C2A'] as const,
  start: { x: 0.1, y: 0 } as const,
  end:   { x: 0.9, y: 1 } as const,
};

// Taxa de serviço brasileira
export const BrazilFees = {
  serviceFeeRate:      0.05,
  serviceFeeMin:       0.99,
  serviceFeeMax:       4.99,
  smallOrderThreshold: 15.00,
  smallOrderFee:       2.00,
};

export function calcServiceFee(subtotal: number): number {
  const fee = subtotal * BrazilFees.serviceFeeRate;
  return Math.min(Math.max(fee, BrazilFees.serviceFeeMin), BrazilFees.serviceFeeMax);
}

export function fmtBRL(value: number): string {
  return value.toFixed(2).replace('.', ',');
}
