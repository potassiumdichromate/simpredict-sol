// app/src/lib/lmsr.ts
//
// Client-side LMSR quote calculator.
// Mirrors the on-chain math for instant price previews without RPC calls.
// Uses JavaScript's floating-point (safe for UI display, not for on-chain).

import BN from 'bn.js';
import { LAMPORTS_PER_SOL, PRICE_PRECISION, BPS_DENOMINATOR } from './constants';

// -----------------------------------------------------------------------
// Core LMSR Math (floating-point for client)
// -----------------------------------------------------------------------

/**
 * LMSR cost function: C(q_yes, q_no) = b * ln(exp(q_yes/b) + exp(q_no/b))
 * All inputs in lamports (numbers).
 * Returns cost in lamports.
 */
export function lmsrCost(qYes: number, qNo: number, b: number): number {
  if (b === 0) return 0;
  const yesOverB = qYes / b;
  const noOverB = qNo / b;
  // log-sum-exp for numerical stability
  const maxVal = Math.max(yesOverB, noOverB);
  const lse = maxVal + Math.log(Math.exp(yesOverB - maxVal) + Math.exp(noOverB - maxVal));
  return b * lse;
}

/**
 * Cost of buying `delta` shares of `outcome`.
 * outcome: 0=YES, 1=NO
 */
export function lmsrBuyCost(
  qYes: number,
  qNo: number,
  b: number,
  outcome: 0 | 1,
  delta: number
): number {
  const newQYes = outcome === 0 ? qYes + delta : qYes;
  const newQNo = outcome === 1 ? qNo + delta : qNo;
  return lmsrCost(newQYes, newQNo, b) - lmsrCost(qYes, qNo, b);
}

/**
 * Current YES price [0, 1]
 * p_yes = exp(q_yes/b) / (exp(q_yes/b) + exp(q_no/b))
 */
export function lmsrYesPrice(qYes: number, qNo: number, b: number): number {
  if (b === 0) return 0.5;
  const diff = (qYes - qNo) / b;
  // Clamp to avoid overflow
  const clamped = Math.max(-40, Math.min(40, diff));
  return 1 / (1 + Math.exp(-clamped));
}

/**
 * Price of YES in percentage (0-100)
 */
export function lmsrYesPricePct(qYes: number, qNo: number, b: number): number {
  return lmsrYesPrice(qYes, qNo, b) * 100;
}

/**
 * Compute price impact of a trade in basis points.
 */
export function computePriceImpact(
  qYes: number,
  qNo: number,
  b: number,
  outcome: 0 | 1,
  delta: number
): number {
  const priceBefore = lmsrYesPrice(qYes, qNo, b);
  const newQYes = outcome === 0 ? qYes + delta : qYes;
  const newQNo = outcome === 1 ? qNo + delta : qNo;
  const priceAfter = lmsrYesPrice(newQYes, newQNo, b);

  const priceChange = Math.abs(priceAfter - priceBefore);
  return Math.round((priceChange / priceBefore) * BPS_DENOMINATOR);
}

// -----------------------------------------------------------------------
// Quote Generation
// -----------------------------------------------------------------------

export interface QuoteInput {
  qYes: BN;
  qNo: BN;
  lmsrB: BN;
  outcome: 0 | 1;
  sharesAmount: BN;
  protocolFeeBps: number;
  creatorFeeBps: number;
}

export interface Quote {
  rawCost: BN;      // cost before fee, in lamports
  fee: BN;          // total fee, in lamports
  totalCost: BN;    // cost + fee, in lamports
  pricePerShare: number; // SOL per share
  yesPriceBefore: number; // 0-100
  yesPriceAfter: number;  // 0-100
  noPrice: number;        // 0-100
  priceImpactBps: number;
  insufficientLiquidity: boolean;
}

export function getQuote(input: QuoteInput): Quote {
  const qYes = input.qYes.toNumber();
  const qNo = input.qNo.toNumber();
  const b = input.lmsrB.toNumber();
  const delta = input.sharesAmount.toNumber();
  const totalFeeBps = input.protocolFeeBps + input.creatorFeeBps;

  const yesPriceBefore = lmsrYesPricePct(qYes, qNo, b);

  // Compute raw cost
  const rawCostNum = lmsrBuyCost(qYes, qNo, b, input.outcome, delta);

  if (!isFinite(rawCostNum) || rawCostNum <= 0) {
    return {
      rawCost: new BN(0),
      fee: new BN(0),
      totalCost: new BN(0),
      pricePerShare: 0,
      yesPriceBefore,
      yesPriceAfter: yesPriceBefore,
      noPrice: 100 - yesPriceBefore,
      priceImpactBps: 0,
      insufficientLiquidity: true,
    };
  }

  const rawCost = Math.ceil(rawCostNum);
  const feeNum = Math.ceil((rawCost * totalFeeBps) / BPS_DENOMINATOR);
  const totalCost = rawCost + feeNum;

  // Price after trade
  const newQYes = input.outcome === 0 ? qYes + delta : qYes;
  const newQNo = input.outcome === 1 ? qNo + delta : qNo;
  const yesPriceAfter = lmsrYesPricePct(newQYes, newQNo, b);

  const pricePerShare = rawCostNum / delta;
  const priceImpact = computePriceImpact(qYes, qNo, b, input.outcome, delta);

  return {
    rawCost: new BN(rawCost),
    fee: new BN(feeNum),
    totalCost: new BN(totalCost),
    pricePerShare,
    yesPriceBefore,
    yesPriceAfter,
    noPrice: 100 - yesPriceAfter,
    priceImpactBps: priceImpact,
    insufficientLiquidity: false,
  };
}

// -----------------------------------------------------------------------
// Formatting Utilities
// -----------------------------------------------------------------------

export function formatPrice(price: number): string {
  return `${price.toFixed(1)}¢`;
}

export function formatSOL(lamports: BN | number, decimals = 4): string {
  const num = typeof lamports === 'number' ? lamports : lamports.toNumber();
  return (num / LAMPORTS_PER_SOL).toFixed(decimals);
}

export function lamportsToSol(lamports: BN): number {
  return lamports.toNumber() / LAMPORTS_PER_SOL;
}

export function solToLamports(sol: number): BN {
  return new BN(Math.floor(sol * LAMPORTS_PER_SOL));
}

export function formatShares(shares: BN): string {
  return (shares.toNumber() / LAMPORTS_PER_SOL).toFixed(2);
}

/**
 * Add slippage to a cost.
 * maxCost = cost * (1 + slippageBps / 10000)
 */
export function addSlippage(cost: BN, slippageBps: number): BN {
  const slippage = cost.muln(slippageBps).divn(BPS_DENOMINATOR);
  return cost.add(slippage);
}

/**
 * Convert PRICE_PRECISION units to percentage.
 * 500_000 -> 50.0
 */
export function priceUnitsToPercent(units: number): number {
  return (units / PRICE_PRECISION) * 100;
}
