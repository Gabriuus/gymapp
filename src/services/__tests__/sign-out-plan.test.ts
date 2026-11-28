import { planSignOut } from '@/services/sign-out-plan';

describe('planSignOut', () => {
  it('sem pendências, prossegue', () => {
    expect(planSignOut(0, false)).toBe('proceed');
    expect(planSignOut(0, true)).toBe('proceed');
  });
  it('com pendências, pede confirmação', () => {
    expect(planSignOut(1, false)).toBe('confirm');
    expect(planSignOut(37, false)).toBe('confirm');
  });
  it('com pendências e confirmação explícita, prossegue', () => {
    expect(planSignOut(5, true)).toBe('proceed');
  });
});
