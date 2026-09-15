import { describe, it, expect } from 'vitest';
import { parseParamId } from '../../src/utils/parseParamId.util';

describe('parseParamId strictness (N1)', () => {
  it('accepts pure-digit strings', () => {
    expect(parseParamId('1')).toBe(1);
    expect(parseParamId('42')).toBe(42);
    expect(parseParamId('999')).toBe(999);
  });

  it('accepts positive integers directly', () => {
    expect(parseParamId(7)).toBe(7);
  });

  it('rejects strings with trailing garbage', () => {
    expect(parseParamId('1;DROP TABLE users')).toBeNaN();
    expect(parseParamId('12abc')).toBeNaN();
    expect(parseParamId('1.5')).toBeNaN();
  });

  it('rejects zero and negative values', () => {
    expect(parseParamId('0')).toBeNaN();
    expect(parseParamId('-1')).toBeNaN();
    expect(parseParamId(0)).toBeNaN();
    expect(parseParamId(-5)).toBeNaN();
  });

  it('rejects empty, whitespace, and non-numeric strings', () => {
    expect(parseParamId('')).toBeNaN();
    expect(parseParamId('   ')).toBeNaN();
    expect(parseParamId('abc')).toBeNaN();
  });

  it('handles arrays by taking the first element', () => {
    expect(parseParamId(['5'])).toBe(5);
    expect(parseParamId(['5', '6'])).toBe(5);
    expect(parseParamId(['bad'])).toBeNaN();
  });

  it('rejects null, undefined, objects', () => {
    expect(parseParamId(null)).toBeNaN();
    expect(parseParamId(undefined)).toBeNaN();
    expect(parseParamId({})).toBeNaN();
  });
});
