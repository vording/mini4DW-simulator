import { describe, expect, it } from 'vitest';
import { resolveTheme } from '../../components/useTheme';

describe('resolveTheme', () => {
  it('端末に合わせる', () => {
    expect(resolveTheme('system', true)).toBe('light');
    expect(resolveTheme('system', false)).toBe('dark');
  });
  it('指定があればそれを使う', () => {
    expect(resolveTheme('light', false)).toBe('light');
    expect(resolveTheme('dark', true)).toBe('dark');
  });
});
