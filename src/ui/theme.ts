import type { TextStyle } from 'react-native';

export const colors = {
  bg: '#0F1115',
  surface: '#191C22',
  surfaceAlt: '#22262E',
  text: '#E9ECF1',
  textMuted: '#8A93A3',
  textFaint: '#5D6574',
  primary: '#3478F6',
  primarySoft: 'rgba(52,120,246,0.16)',
  warmup: '#F5A524',
  danger: '#E5484D',
  dangerSoft: 'rgba(229,72,77,0.14)',
  success: '#30A46C',
  border: '#2A2F38',
} as const;

export const radii = { card: 16, control: 8, pill: 999 } as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;

/** Inter carregada por peso (cada peso é uma família). Nunca use `fontWeight` com estas famílias. */
export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

export const typography = {
  display: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34 },
  title: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 28 },
  heading: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21 },
  label: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: fonts.semibold, fontSize: 11, lineHeight: 14, letterSpacing: 0.6, textTransform: 'uppercase' },
} satisfies Record<string, TextStyle>;

/** Números de largura fixa: timer e tabelas não "dançam" quando os dígitos mudam. */
export const tabular: TextStyle = { fontVariant: ['tabular-nums'] };

/** Cor da barra lateral de cada supersérie, pelo número do grupo (1, 2, 3...). */
export const supersetPalette = ['#7C5CFF', '#14B8A6', '#F472B6', '#F5A524'] as const;

export function supersetColor(group: number): string {
  return supersetPalette[(Math.max(1, group) - 1) % supersetPalette.length];
}
