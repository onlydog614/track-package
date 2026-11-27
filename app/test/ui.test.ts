import { cleanNumber } from '../src/ui/components/ui';

describe('數字輸入整理', () => {
  it('全形轉半形', () => {
    expect(cleanNumber('７８５６３', false)).toBe('78563');
    expect(cleanNumber('３０．５', true)).toBe('30.5');
  });
  it('整數欄位遇到小數點只取整數', () => {
    expect(cleanNumber('78563.5', false)).toBe('78563');
  });
  it('去掉千分位與其他字元', () => {
    expect(cleanNumber('78,563', false)).toBe('78563');
    expect(cleanNumber('1.2.3', true)).toBe('1.23');
  });
});
