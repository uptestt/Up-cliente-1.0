export const Gradient = {
  primary: ['#C94E00', '#E86200', '#FF8C2A'] as const,
  start: { x: 0.1, y: 0 } as const,
  end:   { x: 0.9, y: 1 } as const,
};

export const Colors = {
  primary: '#FF6B00',
  primaryDark: '#C94E00',
  primaryLight: '#FF8C2A',
  secondary: '#FFF3E8',
  surface: '#F7F7F7',
  background: '#FFFFFF',
  text: '#1A1A1A',
  textSecondary: '#666666',
  textLight: '#AAAAAA',
  border: '#EBEBEB',
  success: '#22C55E',
  error: '#EF4444',
  warning: '#F59E0B',
  star: '#F59E0B',
  overlay: 'rgba(0,0,0,0.5)',
};

export const Fonts = {
  regular: 'Nunito_400Regular',
  semiBold: 'Nunito_600SemiBold',
  bold: 'Nunito_700Bold',
  extraBold: 'Nunito_800ExtraBold',
  black: 'Nunito_900Black',
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const Radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 9999,
};

export const FontSize = {
  xs: 11,
  sm: 13,
  md: 15,
  base: 16,
  lg: 18,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

export const Shadow = {
  sm: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  md: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 4,
  },
  lg: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 16,
    elevation: 8,
  },
};
