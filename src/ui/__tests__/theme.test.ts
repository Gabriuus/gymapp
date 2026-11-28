import { colors, fonts, radii, supersetColor, supersetPalette, tabular, typography } from '@/ui/theme';

describe('theme Dark atlético', () => {
  it('usa os tokens da spec', () => {
    expect(colors.bg).toBe('#0F1115');
    expect(colors.surface).toBe('#191C22');
    expect(colors.primary).toBe('#3478F6');
    expect(colors.warmup).toBe('#F5A524');
    expect(radii.card).toBe(16);
    expect(radii.control).toBe(8);
  });

  it('Inter por peso, números tabulares e cores de supersérie', () => {
    expect(fonts.regular).toBe('Inter_400Regular');
    expect(fonts.bold).toBe('Inter_700Bold');
    expect(typography.body.fontFamily).toBe(fonts.regular);
    expect(tabular.fontVariant).toEqual(['tabular-nums']);
    expect(radii.pill).toBe(999);
    expect(supersetColor(1)).toBe(supersetPalette[0]);
    expect(supersetColor(2)).toBe(supersetPalette[1]);
    expect(supersetColor(supersetPalette.length + 1)).toBe(supersetPalette[0]);
  });
});
