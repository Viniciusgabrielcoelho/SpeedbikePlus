import type { TextStyle } from 'react-native';

/**
 * Tokens do design system do Speedbike+.
 * Tema escuro único (paddock / oficina) com foco em leitura rápida de dados:
 * fundo grafite, superfícies em camadas, vermelho de destaque e tipografia
 * condensada em caixa alta para rótulos.
 */
export const colors = {
  bg: '#0E1014',
  surface: '#161A21',
  surfaceAlt: '#1E242D',
  surfaceRaised: '#2A313C',
  border: '#313946',
  borderStrong: '#434E5E',
  primary: '#E11D48',
  primaryDim: '#B91C3C',
  /** Estado positivo / permissão concedida, distinto do acento vermelho. */
  success: '#00E676',
  successMuted: 'rgba(0, 230, 118, 0.14)',
  accent: '#FF944D',
  danger: '#FF3B30',
  warning: '#FFB020',
  text: '#F7F8FB',
  muted: '#9AA5B4',
  /** Extras derivados dos tokens base. */
  onPrimary: '#FFF5F6',
  overlay: 'rgba(0, 0, 0, 0.78)',
  primaryMuted: 'rgba(225, 29, 72, 0.14)',
  accentMuted: 'rgba(255, 148, 77, 0.12)',
  dangerMuted: 'rgba(255, 59, 48, 0.12)',
  warningMuted: 'rgba(255, 176, 32, 0.12)',
  /** Brilho sutil de topo usado em cartões e superfícies elevadas. */
  highlight: 'rgba(255, 255, 255, 0.06)',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999,
} as const;

export const typography = {
  /** Rótulo pequeno em caixa alta usado em cabeçalhos de seção. */
  overline: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.muted,
    letterSpacing: 1.8,
    textTransform: 'uppercase',
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: colors.text,
    letterSpacing: 0.2,
  },
  subtitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
    letterSpacing: 0.4,
  },
  body: {
    fontSize: 15,
    fontWeight: '400',
    color: colors.text,
    lineHeight: 22,
  },
  caption: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.muted,
    letterSpacing: 0.4,
  },
  /** Números grandes de instrumento (tabular para não "dançar"). */
  metric: {
    fontSize: 30,
    fontWeight: '800',
    color: colors.text,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.4,
  },
} satisfies Record<string, TextStyle>;

/** Sombra padrão dos elementos elevados (Android usa elevation). */
export const elevation = {
  card: {
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  /** Halo discreto na cor de destaque para ações primárias. */
  glow: {
    shadowColor: colors.primary,
    shadowOpacity: 0.3,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
} as const;

export const theme = {
  colors,
  spacing,
  radius,
  typography,
  elevation,
} as const;

export type Theme = typeof theme;

export default theme;
