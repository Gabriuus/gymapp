import { colors, radii } from '@/ui/theme';

describe('theme Dark atlético', () => {
  it('usa os tokens da spec', () => {
    expect(colors.bg).toBe('#0F1115');
    expect(colors.surface).toBe('#191C22');
    expect(colors.primary).toBe('#3478F6');
    expect(colors.warmup).toBe('#F5A524');
    expect(radii.card).toBe(16);
    expect(radii.control).toBe(8);
  });
});
