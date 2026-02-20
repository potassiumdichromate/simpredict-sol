// app/src/components/MarketCard.tsx

'use client';

import React from 'react';
import Link from 'next/link';
import { Market } from '../types';
import { LAMPORTS_PER_SOL } from '../lib/constants';
import { priceUnitsToPercent } from '../lib/lmsr';

interface MarketCardProps {
  market: Market;
}

function TimeRemaining({ expiryTs }: { expiryTs: { toNumber: () => number } }) {
  const now = Date.now() / 1000;
  const remaining = expiryTs.toNumber() - now;

  if (remaining <= 0) {
    return <span className="text-red-400 text-xs font-medium">Expired</span>;
  }

  const days = Math.floor(remaining / 86400);
  const hours = Math.floor((remaining % 86400) / 3600);

  if (days > 0) {
    return (
      <span className="text-slate-400 text-xs">
        {days}d {hours}h remaining
      </span>
    );
  }

  const minutes = Math.floor((remaining % 3600) / 60);
  return (
    <span className="text-amber-400 text-xs font-medium">
      {hours}h {minutes}m remaining
    </span>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    Active: 'bg-green-900/50 text-green-400 border-green-800',
    Paused: 'bg-amber-900/50 text-amber-400 border-amber-800',
    Resolved: 'bg-blue-900/50 text-blue-400 border-blue-800',
    Voided: 'bg-slate-700 text-slate-400 border-slate-600',
  };

  return (
    <span
      className={`text-xs px-2 py-0.5 rounded-full border font-medium ${
        styles[status] || styles.Voided
      }`}
    >
      {status}
    </span>
  );
}

export function MarketCard({ market }: MarketCardProps) {
  const yesPrice = priceUnitsToPercent(market.lastYesPrice);
  const noPrice = 100 - yesPrice;
  const totalCollateralSol = market.totalCollateral.toNumber() / LAMPORTS_PER_SOL;
  const volumeSol = market.totalVolume.toNumber() / LAMPORTS_PER_SOL;

  const marketKey = market.publicKey.toBase58();

  return (
    <Link href={`/markets/${marketKey}`}>
      <div className="bg-slate-800/60 border border-slate-700 rounded-2xl p-5 hover:border-indigo-500/50 hover:bg-slate-800/80 transition-all duration-200 cursor-pointer group">
        {/* Header */}
        <div className="flex items-start justify-between mb-4">
          <div className="flex-1 pr-2">
            <h3 className="text-white font-semibold text-sm leading-tight line-clamp-2 group-hover:text-indigo-300 transition-colors">
              {market.name}
            </h3>
            <div className="flex items-center gap-2 mt-2">
              <StatusBadge status={market.status} />
              <span className="text-slate-500 text-xs">
                {market.resolutionType === 'OraclePrice' ? 'Oracle' : 'Multisig'}
              </span>
            </div>
          </div>
          <div className="text-right flex-shrink-0">
            <TimeRemaining expiryTs={market.expiryTs} />
          </div>
        </div>

        {/* Price Bar */}
        <div className="mb-4">
          <div className="flex justify-between text-xs mb-1.5">
            <span className="text-green-400 font-medium">YES {yesPrice.toFixed(1)}¢</span>
            <span className="text-red-400 font-medium">NO {noPrice.toFixed(1)}¢</span>
          </div>
          <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-green-500 to-green-400 rounded-full transition-all duration-500"
              style={{ width: `${yesPrice}%` }}
            />
          </div>
          <div className="flex justify-between mt-1 text-xs text-slate-500">
            <span>{yesPrice.toFixed(1)}%</span>
            <span>{noPrice.toFixed(1)}%</span>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-3 pt-3 border-t border-slate-700/50">
          <div className="text-center">
            <div className="text-white text-sm font-semibold">
              {totalCollateralSol.toFixed(1)}
            </div>
            <div className="text-slate-500 text-xs">SOL Pool</div>
          </div>
          <div className="text-center">
            <div className="text-white text-sm font-semibold">
              {volumeSol.toFixed(1)}
            </div>
            <div className="text-slate-500 text-xs">Volume</div>
          </div>
          <div className="text-center">
            <div className="text-white text-sm font-semibold">
              {market.tradeCount.toNumber().toLocaleString()}
            </div>
            <div className="text-slate-500 text-xs">Trades</div>
          </div>
        </div>

        {/* Resolved indicator */}
        {market.status === 'Resolved' && market.winningOutcome !== 255 && (
          <div
            className={`mt-3 text-center text-xs font-bold py-1.5 rounded-lg ${
              market.winningOutcome === 0
                ? 'bg-green-900/40 text-green-400'
                : 'bg-red-900/40 text-red-400'
            }`}
          >
            {market.winningOutcome === 0 ? 'YES WON' : 'NO WON'}
          </div>
        )}
      </div>
    </Link>
  );
}
