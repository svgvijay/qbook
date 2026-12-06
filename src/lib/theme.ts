import { useColorScheme } from 'react-native';

const light = {
  bg: '#F5F6FA',
  card: '#FFFFFF',
  text: '#151821',
  muted: '#6A7080',
  border: '#E2E5EC',
  primary: '#13917A',
  primarySoft: '#DDF3EE',
  onPrimary: '#FFFFFF',
  chip: '#ECEEF3',
  positive: '#13917A',
  negative: '#C94343',
  negativeSoft: '#FBE7E7',
};

const dark: typeof light = {
  bg: '#0F1115',
  card: '#1A1D24',
  text: '#ECEEF3',
  muted: '#9AA1B2',
  border: '#2A2E38',
  primary: '#3CC3A8',
  primarySoft: '#173A33',
  onPrimary: '#06221C',
  chip: '#262A33',
  positive: '#3CC3A8',
  negative: '#F07272',
  negativeSoft: '#3A1E1E',
};

export type Theme = typeof light;

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}
