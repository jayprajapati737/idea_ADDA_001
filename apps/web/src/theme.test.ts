import { describe, expect, it } from 'vitest';
import { calculateCommission, formatINR } from '@syi/shared';

describe('Web pricing & earnings calculator integration', () => {
  it('computes seller 95% proceeds and 5% platform commission for UI preview', () => {
    const breakdown = calculateCommission(149900, 500);
    expect(formatINR(breakdown.grossPaise)).toBe('₹1,499');
    expect(formatINR(breakdown.commissionPaise, true)).toBe('₹74.95');
    expect(formatINR(breakdown.sellerProceedsPaise, true)).toBe('₹1,424.05');
  });
});
