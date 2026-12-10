import { describe, it, expect } from 'vitest';
import { normalizePhone, isValidNationalId } from '../utils';

describe('normalizePhone', () => {
  it('should normalize standard phone number', () => {
    expect(normalizePhone('09123456789')).toBe('09123456789');
  });

  it('should normalize +98 prefix', () => {
    expect(normalizePhone('+989123456789')).toBe('09123456789');
  });

  it('should normalize 98 prefix', () => {
    expect(normalizePhone('989123456789')).toBe('09123456789');
  });

  it('should normalize 9 prefix without 0', () => {
    expect(normalizePhone('9123456789')).toBe('09123456789');
  });

  it('should convert persian digits', () => {
    expect(normalizePhone('۰۹۱۲۳۴۵۶۷۸۹')).toBe('09123456789');
  });

  it('should strip non-digits', () => {
    expect(normalizePhone('0912-345-6789')).toBe('09123456789');
    expect(normalizePhone('0912 345 6789')).toBe('09123456789');
  });

  it('should return null for invalid numbers', () => {
    expect(normalizePhone('0912345')).toBeNull(); // too short
    expect(normalizePhone('08123456789')).toBeNull(); // wrong prefix
    expect(normalizePhone('')).toBeNull();
  });
});

describe('isValidNationalId', () => {
  it('should return true for valid national IDs', () => {
    expect(isValidNationalId('0012345678')).toBe(false); // just random numbers usually fail
    
    // Using a known valid test national ID: 0123456789
    // Wait, let's use a real mathematical one. 
    // sum = 0*10 + 1*9 + 2*8 + 3*7 + 4*6 + 5*5 + 6*4 + 7*3 + 8*2 = 9 + 16 + 21 + 24 + 25 + 24 + 21 + 16 = 156
    // 156 % 11 = 2
    // if remainder = 2, check must be 11 - 2 = 9.
    // So 0123456789 should be valid.
    expect(isValidNationalId('0123456789')).toBe(true);
  });

  it('should convert persian digits', () => {
    expect(isValidNationalId('۰۱۲۳۴۵۶۷۸۹')).toBe(true);
  });

  it('should return false for invalid formats', () => {
    expect(isValidNationalId('123456')).toBe(false);
    expect(isValidNationalId('abcdefghij')).toBe(false);
    expect(isValidNationalId('0123456781')).toBe(false); // Wrong checksum
  });
});
