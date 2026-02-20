// sdk/src/utils/math.ts

import BN from 'bn.js';

export const LAMPORTS_PER_SOL = new BN(1_000_000_000);
export const BPS_DENOMINATOR = new BN(10_000);
export const PRICE_PRECISION = new BN(1_000_000);

/**
 * Convert SOL to lamports
 */
export function solToLamports(sol: number): BN {
  return new BN(Math.floor(sol * 1e9));
}

/**
 * Convert lamports to SOL
 */
export function lamportsToSol(lamports: BN): number {
  return lamports.toNumber() / 1e9;
}

/**
 * Add slippage tolerance to an amount
 * maxCost = cost * (1 + slippageBps / 10000)
 */
export function addSlippage(amount: BN, slippageBps: number): BN {
  const slippage = amount.muln(slippageBps).div(BPS_DENOMINATOR);
  return amount.add(slippage);
}

/**
 * Safe checked addition
 */
export function checkedAdd(a: BN, b: BN): BN {
  const result = a.add(b);
  // Check for overflow (BN doesn't throw)
  if (result.lt(a) || result.lt(b)) {
    throw new Error('Arithmetic overflow');
  }
  return result;
}

/**
 * Safe checked multiplication
 */
export function checkedMul(a: BN, b: BN): BN {
  if (a.isZero() || b.isZero()) return new BN(0);
  const result = a.mul(b);
  if (!b.isZero() && !result.div(b).eq(a)) {
    throw new Error('Arithmetic overflow');
  }
  return result;
}

/**
 * Format BN as SOL string
 */
export function formatSol(lamports: BN, decimals = 4): string {
  const sol = lamports.toNumber() / 1e9;
  return sol.toFixed(decimals);
}

/**
 * Convert PRICE_PRECISION units to percentage (0-100)
 */
export function priceUnitsToPercent(units: BN | number): number {
  const n = typeof units === 'number' ? units : units.toNumber();
  return (n / 1_000_000) * 100;
}
