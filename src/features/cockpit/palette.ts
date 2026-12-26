import type { TextStyle, ViewStyle } from 'react-native';

/** Tokens locais do cockpit: grafite em camadas + acento vermelho esportivo. */
export const cockpitColors = {
  backdrop: '#101216',
  graphiteDeep: '#14181E',
  graphite: '#181C22',
  graphiteRaised: '#222831',
  surface: '#181C22',
  surfaceAlt: '#222831',
  surfaceRaised: '#2A313C',
  border: '#303846',
  borderStrong: '#414C5C',
  red: '#FF3B30',
  crimson: '#E11D48',
  ember: '#FF944D',
  redMuted: 'rgba(255, 59, 48, 0.14)',
  redGlow: 'rgba(255, 59, 48, 0.28)',
  green: '#00E676',
  greenMuted: 'rgba(0, 230, 118, 0.14)',
  purple: '#A78BFA',
  purpleMuted: 'rgba(167, 139, 250, 0.14)',
  blue: '#38BDF8',
  amber: '#FFB020',
  text: '#F7F8FB',
  textSoft: '#D2D8E2',
  muted: '#9AA5B4',
  dim: '#667182',
  highlight: 'rgba(255, 255, 255, 0.08)',
  highlightSoft: 'rgba(255, 255, 255, 0.035)',
  shadow: '#05070A',
} as const;

export const cockpitTypography = {
  overline: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.8,
    textTransform: 'uppercase',
    color: cockpitColors.muted,
  },
  caption: {
    fontSize: 11,
    fontWeight: '500',
    letterSpacing: 0.4,
    color: cockpitColors.muted,
  },
  value: {
    fontWeight: '800',
    color: cockpitColors.text,
    fontVariant: ['tabular-nums'],
  },
} satisfies Record<string, TextStyle>;

export const cockpitShadows = {
  card: {
    shadowColor: cockpitColors.shadow,
    shadowOpacity: 0.55,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  redGlow: {
    shadowColor: cockpitColors.red,
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
} satisfies Record<string, ViewStyle>;
