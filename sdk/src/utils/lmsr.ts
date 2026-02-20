// sdk/src/utils/lmsr.ts
// Client-side LMSR utilities for the SDK

import BN from 'bn.js';
import { PRICE_PRECISION } from './math';

const BPS_DEN = 10_000;

/**
 * LMSR cost function (floating-point for client-side quotes)
 * C(q) = b * ln(exp(q_yes/b) + exp(q_no/b))
 */
export function lmsrCost(qYes: number, qNo: number, b: number): number {
  const yesOverB = qYes / b;
  const noOverB = qNo / b;
  const maxVal = Math.max(yesOverB, noOverB);
  const lse = maxVal + Math.log(Math.exp(yesOverB - maxVal) + Math.exp(noOverB - maxVal));
  return b * lse;
}

/**
 * Cost of buying delta shares of outcome
 */
export function lmsrBuyCost(
  qYes: number,
  qNo: number,
  b: number,
  outcome: 0 | 1,
  delta: number
): number {
  const nqYes = outcome === 0 ? qYes + delta : qYes;
  const nqNo = outcome === 1 ? qNo + delta : qNo;
  return lmsrCost(nqYes, nqNo, b) - lmsrCost(qYes, qNo, b);
}

/**
 * YES price in [0, 1]
 */
export function lmsrYesPrice(qYes: number, qNo: number, b: number): number {
  const diff = Math.max(-40, Math.min(40, (qYes - qNo) / b));
  return 1 / (1 + Math.exp(-diff));
}

/**
 * Get quote for buying shares
 */
export interface TradeQuote {
  rawCost: BN;
  fee: BN;
  totalCost: BN;
  yesPriceAfter: number; // 0-100
  noPrice: number;
  priceImpactBps: number;
  pricePerShare: number;
}

export function getQuote(
  qYes: BN,
  qNo: BN,
  lmsrB: BN,
  outcome: 0 | 1,
  sharesAmount: BN,
  totalFeeBps: number
): TradeQuote {
  const qYesN = qYes.toNumber();
  const qNoN = qNo.toNumber();
  const bN = lmsrB.toNumber();
  const deltaN = sharesAmount.toNumber();

  const priceBefore = lmsrYesPrice(qYesN, qNoN, bN);
  const rawCostN = Math.ceil(lmsrBuyCost(qYesN, qNoN, bN, outcome, deltaN));

  if (rawCostN <= 0 || !isFinite(rawCostN)) {
    return {
      rawCost: new BN(0),
      fee: new BN(0),
      totalCost: new BN(0),
      yesPriceAfter: priceBefore * 100,
      noPrice: (1 - priceBefore) * 100,
      priceImpactBps: 0,
      pricePerShare: 0,
    };
  }

  const feeN = Math.ceil((rawCostN * totalFeeBps) / BPS_DEN);
  const totalN = rawCostN + feeN;

  const nqYes = outcome === 0 ? qYesN + deltaN : qYesN;
  const nqNo = outcome === 1 ? qNoN + deltaN : qNoN;
  const priceAfter = lmsrYesPrice(nqYes, nqNo, bN);

  const priceDiff = Math.abs(priceAfter - priceBefore);
  const priceImpact = Math.round((priceDiff / priceBefore) * BPS_DEN);

  return {
    rawCost: new BN(rawCostN),
    fee: new BN(feeN),
    totalCost: new BN(totalN),
    yesPriceAfter: priceAfter * 100,
    noPrice: (1 - priceAfter) * 100,
    priceImpactBps: priceImpact,
    pricePerShare: rawCostN / deltaN,
  };
}
