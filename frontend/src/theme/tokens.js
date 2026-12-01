import { Platform } from 'react-native';

export const MONO_FONT = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
});

export const RADII = {
  xs: 4,
  sm: 6,
  md: 8,
  lg: 10,
};

export const LIGHT_THEME = {
  isHighContrast: false,

  // Paleta hospitalar/clínica: Marinho Institucional + Verde-Petróleo Clínico
  navy: '#0C2340',
  navyMid: '#16355B',
  primary: '#0E6B73',
  primaryHover: '#0A555C',
  primarySoft: '#EBF7F7',
  primaryBorder: '#B7E1E4',

  // Superfícies neutras calmas (reduz fadiga ocular em turnos de recepção)
  bg: '#F1F5F9',
  surface: '#FFFFFF',
  surfaceSubtle: '#F8FAFC',
  border: '#D8E1EB',
  borderStrong: '#B8C5D4',

  // Tipografia
  text: '#102A43',
  textSecondary: '#486581',
  textMuted: '#627D98',
  onPrimary: '#FFFFFF',
  onNavy: '#FFFFFF',

  // Semântica de prioridades (discreta, clínica, WCAG AA+)
  sp: '#B42318',
  spBg: '#FEF3F2',
  spBorder: '#FECDCA',

  se: '#0E6B73',
  seBg: '#EBF7F7',
  seBorder: '#B7E1E4',

  sg: '#243B53',
  sgBg: '#F0F4F8',
  sgBorder: '#CBD5E1',

  // Estados operacionais
  success: '#166534',
  successBg: '#F0FDF4',
  successBorder: '#BBF7D0',

  warning: '#9A3412',
  warningStrong: '#D97706',
  warningBg: '#FFFBEB',
  warningBorder: '#FDE68A',
  onWarning: '#FFFFFF',

  danger: '#991B1B',
  dangerBg: '#FEF2F2',
  dangerBorder: '#FECACA',

  // Painel TV (contraste calibrado para leitura >= 3m)
  panelBg: '#0C2340',
  panelSurface: '#132F52',
  panelText: '#FFFFFF',
  panelMuted: 'rgba(255, 255, 255, 0.72)',
  panelDeskBg: '#FFFFFF',
  panelDeskText: '#0C2340',
};

export const HIGH_CONTRAST_THEME = {
  isHighContrast: true,

  navy: '#000000',
  navyMid: '#121212',
  primary: '#FFD60A',
  primaryHover: '#FFE047',
  primarySoft: '#1C1A07',
  primaryBorder: '#FFD60A',

  bg: '#000000',
  surface: '#0B0B0B',
  surfaceSubtle: '#141414',
  border: '#FFFFFF',
  borderStrong: '#FFD60A',

  text: '#FFFFFF',
  textSecondary: '#F1F5F9',
  textMuted: '#E2E8F0',
  onPrimary: '#000000',
  onNavy: '#FFFFFF',

  sp: '#FF6B6B',
  spBg: '#260808',
  spBorder: '#FF6B6B',

  se: '#2DD4BF',
  seBg: '#062622',
  seBorder: '#2DD4BF',

  sg: '#93C5FD',
  sgBg: '#0B1D36',
  sgBorder: '#93C5FD',

  success: '#4ADE80',
  successBg: '#052611',
  successBorder: '#4ADE80',

  warning: '#FBBF24',
  warningStrong: '#FFD60A',
  warningBg: '#261C04',
  warningBorder: '#FFD60A',
  onWarning: '#000000',

  danger: '#F87171',
  dangerBg: '#260808',
  dangerBorder: '#F87171',

  panelBg: '#000000',
  panelSurface: '#121212',
  panelText: '#FFFFFF',
  panelMuted: '#E2E8F0',
  panelDeskBg: '#FFD60A',
  panelDeskText: '#000000',
};

export function getTheme(highContrast = false) {
  return highContrast ? HIGH_CONTRAST_THEME : LIGHT_THEME;
}

export function scaleFont(size, factor = 1) {
  return Math.round(size * factor);
}
