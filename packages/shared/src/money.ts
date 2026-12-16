export const DEFAULT_COMMISSION_BPS = 500; // 5.00%
export const BPS_DENOMINATOR = 10000;
export const PREMIUM_DISCOVERY_PRICE_PAISE = 2000; // ₹20.00
export const PREMIUM_DISCOVERY_LIMIT = 10;

export interface CommissionBreakdown {
  grossPaise: number;
  commissionBps: number;
  commissionPaise: number;
  sellerProceedsPaise: number;
}

/**
 * Computes exact integer paise commission and seller proceeds using BigInt arithmetic.
 * Never uses floating-point math for financial ledger values.
 * Half-up rounding is applied deterministically at 0.5 paise: (gross * bps + 5000) / 10000.
 */
export function calculateCommission(
  grossPaise: number,
  commissionBps: number = DEFAULT_COMMISSION_BPS
): CommissionBreakdown {
  if (!Number.isInteger(grossPaise) || grossPaise < 0) {
    throw new Error('grossPaise must be a non-negative integer');
  }
  if (!Number.isInteger(commissionBps) || commissionBps < 0 || commissionBps > 5000) {
    throw new Error('commissionBps must be an integer between 0 and 5000');
  }

  const gross = BigInt(grossPaise);
  const bps = BigInt(commissionBps);
  const denom = BigInt(BPS_DENOMINATOR);
  const half = BigInt(BPS_DENOMINATOR / 2);

  const commission = (gross * bps + half) / denom;
  const sellerProceeds = gross - commission;

  return {
    grossPaise,
    commissionBps,
    commissionPaise: Number(commission),
    sellerProceedsPaise: Number(sellerProceeds),
  };
}

/**
 * Formats integer paise into Indian Rupee display string, e.g. 149900 -> "₹1,499" or 7495 -> "₹74.95".
 */
export function formatINR(paise: number, showDecimalsWhenZero = false): string {
  const isNegative = paise < 0;
  const abs = Math.abs(Math.trunc(paise));
  const rupees = Math.floor(abs / 100);
  const remPaise = abs % 100;

  const formattedRupees = new Intl.NumberFormat('en-IN').format(rupees);
  const prefix = isNegative ? '-₹' : '₹';

  if (remPaise === 0 && !showDecimalsWhenZero) {
    return `${prefix}${formattedRupees}`;
  }
  return `${prefix}${formattedRupees}.${remPaise.toString().padStart(2, '0')}`;
}

export function rupeesToPaise(rupees: number): number {
  if (!Number.isFinite(rupees) || rupees < 0) {
    throw new Error('Invalid INR amount');
  }
  return Math.round(rupees * 100);
}
