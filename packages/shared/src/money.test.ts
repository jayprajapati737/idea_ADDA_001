import { describe, expect, it } from 'vitest';
import { calculateCommission, formatINR, rupeesToPaise } from './money.js';

describe('Financial integer-paise arithmetic', () => {
  it('calculates exact 5% commission for ₹1,499', () => {
    const result = calculateCommission(149900, 500);
    expect(result.grossPaise).toBe(149900);
    expect(result.commissionPaise).toBe(7495); // ₹74.95
    expect(result.sellerProceedsPaise).toBe(142405); // ₹1,424.05
    expect(result.commissionPaise + result.sellerProceedsPaise).toBe(result.grossPaise);
  });

  it('maintains conservation invariant across arbitrary amounts and rates', () => {
    for (const gross of [100, 101, 1999, 4900, 99999, 1234567]) {
      for (const bps of [0, 250, 500, 750, 1000, 1500]) {
        const res = calculateCommission(gross, bps);
        expect(res.commissionPaise + res.sellerProceedsPaise).toBe(gross);
        expect(Number.isInteger(res.commissionPaise)).toBe(true);
        expect(Number.isInteger(res.sellerProceedsPaise)).toBe(true);
      }
    }
  });

  it('formats INR accurately', () => {
    expect(formatINR(149900)).toBe('₹1,499');
    expect(formatINR(7495)).toBe('₹74.95');
    expect(formatINR(142405)).toBe('₹1,424.05');
    expect(formatINR(2000)).toBe('₹20');
  });

  it('converts rupees to integer paise cleanly', () => {
    expect(rupeesToPaise(1499)).toBe(149900);
    expect(rupeesToPaise(74.95)).toBe(7495);
  });
});
