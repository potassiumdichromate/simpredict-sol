// app/src/app/markets/[id]/page.tsx

'use client';

import React, { useState } from 'react';
import { useParams } from 'next/navigation';
import { useWallet } from '@solana/wallet-adapter-react';
import {
  useMarket,
  useMarketStats,
  useRecentTrades,
  usePosition,
  useRedeemShares,
} from '../../../hooks/useMarket';
import { MarketCard } from '../../../components/MarketCard';
import { BuySharesModal } from '../../../components/BuySharesModal';
import { PriceChart } from '../../../components/PriceChart';
import { PriceChartInterval } from '../../../lib/constants';
import { formatSOL, priceUnitsToPercent } from '../../../lib/lmsr';
import { LAMPORTS_PER_SOL } from '../../../lib/constants';
import BN from 'bn.js';

export default function MarketDetailPage() {
  const params = useParams();
  const marketId = params.id as string;
  const { publicKey } = useWallet();

  const [chartInterval, setChartInterval] = useState<PriceChartInterval>('1D');
  const [buyModalOpen, setBuyModalOpen] = useState(false);
  const [activeOutcomeTab, setActiveOutcomeTab] = useState(0);

  const { data: market, isLoading: marketLoading } = useMarket(marketId);
  const { data: stats, isLoading: statsLoading } = useMarketStats(marketId, chartInterval);
  const { data: trades } = useRecentTrades(marketId, 20);
  const { data: position } = usePosition(marketId, publicKey?.toBase58() ?? null);
  const redeemMutation = useRedeemShares();

  if (marketLoading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-10 animate-pulse">
        <div className="h-8 bg-slate-800 rounded w-2/3 mb-4" />
        <div className="h-4 bg-slate-800 rounded w-1/3 mb-8" />
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <div className="h-64 bg-slate-800 rounded-2xl" />
            <div className="h-48 bg-slate-800 rounded-2xl" />
          </div>
          <div className="space-y-4">
            <div className="h-48 bg-slate-800 rounded-2xl" />
            <div className="h-32 bg-slate-800 rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  if (!market) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-20 text-center">
        <div className="text-slate-400 text-xl mb-2">Market not found</div>
        <a href="/markets" className="text-indigo-400 hover:text-indigo-300 text-sm">
          Back to markets
        </a>
      </div>
    );
  }

  const yesPrice = priceUnitsToPercent(market.lastYesPrice);
  const noPrice = 100 - yesPrice;
  const expiryDate = new Date(market.expiryTs.toNumber() * 1000);
  const isExpired = Date.now() / 1000 >= market.expiryTs.toNumber();
  const canRedeem =
    market.status === 'Resolved' &&
    position &&
    !position.redeemed &&
    position.shares[market.winningOutcome]?.gt(new BN(0));

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-slate-500 mb-6">
        <a href="/markets" className="hover:text-slate-300 transition-colors">
          Markets
        </a>
        <span>/</span>
        <span className="text-slate-300 truncate max-w-xs">{market.name}</span>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Main content */}
        <div className="lg:col-span-2 space-y-5">
          {/* Market header */}
          <div className="bg-slate-800/40 border border-slate-700 rounded-2xl p-6">
            <div className="flex items-start justify-between gap-4 mb-4">
              <h1 className="text-xl font-bold text-white leading-tight">{market.name}</h1>
              <div className="flex items-center gap-2 flex-shrink-0">
                <span
                  className={`text-xs px-2 py-1 rounded-full border font-medium ${
                    market.status === 'Active'
                      ? 'bg-green-900/50 text-green-400 border-green-800'
                      : market.status === 'Resolved'
                      ? 'bg-blue-900/50 text-blue-400 border-blue-800'
                      : 'bg-slate-700 text-slate-400 border-slate-600'
                  }`}
                >
                  {market.status}
                </span>
              </div>
            </div>

            {market.description && (
              <p className="text-slate-400 text-sm leading-relaxed mb-5">
                {market.description}
              </p>
            )}

            {/* Price display */}
            <div className="grid grid-cols-2 gap-3 mb-5">
              <div className="bg-green-900/20 border border-green-800/40 rounded-xl p-4 text-center">
                <div className="text-green-400 text-3xl font-black mb-1">
                  {yesPrice.toFixed(1)}¢
                </div>
                <div className="text-green-600 text-sm font-medium">YES</div>
              </div>
              <div className="bg-red-900/20 border border-red-800/40 rounded-xl p-4 text-center">
                <div className="text-red-400 text-3xl font-black mb-1">
                  {noPrice.toFixed(1)}¢
                </div>
                <div className="text-red-600 text-sm font-medium">NO</div>
              </div>
            </div>

            {/* Price bar */}
            <div className="h-3 bg-slate-700 rounded-full overflow-hidden mb-2">
              <div
                className="h-full bg-gradient-to-r from-green-500 to-green-400 rounded-full transition-all duration-500"
                style={{ width: `${yesPrice}%` }}
              />
            </div>

            {/* Market info */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-5 pt-5 border-t border-slate-700">
              <div>
                <div className="text-slate-500 text-xs mb-1">Resolution</div>
                <div className="text-white text-sm font-medium">
                  {market.resolutionType === 'OraclePrice' ? 'Oracle (Pyth)' : 'Multisig'}
                </div>
              </div>
              <div>
                <div className="text-slate-500 text-xs mb-1">Expires</div>
                <div className="text-white text-sm font-medium">
                  {expiryDate.toLocaleDateString()}
                </div>
              </div>
              <div>
                <div className="text-slate-500 text-xs mb-1">Pool</div>
                <div className="text-white text-sm font-medium">
                  {(market.totalCollateral.toNumber() / LAMPORTS_PER_SOL).toFixed(2)} SOL
                </div>
              </div>
              <div>
                <div className="text-slate-500 text-xs mb-1">Volume</div>
                <div className="text-white text-sm font-medium">
                  {(market.totalVolume.toNumber() / LAMPORTS_PER_SOL).toFixed(2)} SOL
                </div>
              </div>
            </div>
          </div>

          {/* Price chart */}
          <PriceChart
            priceHistory={stats?.priceHistory ?? []}
            interval={chartInterval}
            onIntervalChange={setChartInterval}
            isLoading={statsLoading}
          />

          {/* Recent trades */}
          <div className="bg-slate-800/40 border border-slate-700 rounded-2xl p-5">
            <h3 className="text-white font-semibold text-sm mb-4">Recent Trades</h3>
            {!trades || trades.length === 0 ? (
              <p className="text-slate-500 text-sm text-center py-6">No trades yet</p>
            ) : (
              <div className="space-y-2">
                {trades.map((trade) => (
                  <div
                    key={trade.signature}
                    className="flex items-center justify-between text-sm py-2 border-b border-slate-700/50 last:border-0"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`text-xs font-bold px-1.5 py-0.5 rounded ${
                          trade.outcome === 0
                            ? 'bg-green-900/60 text-green-400'
                            : 'bg-red-900/60 text-red-400'
                        }`}
                      >
                        {trade.outcome === 0 ? 'YES' : 'NO'}
                      </span>
                      <span className="text-slate-400 font-mono text-xs">
                        {trade.trader.slice(0, 4)}...{trade.trader.slice(-4)}
                      </span>
                    </div>
                    <div className="text-right">
                      <div className="text-white text-xs">
                        {(Number(trade.costLamports) / LAMPORTS_PER_SOL).toFixed(3)} SOL
                      </div>
                      <div className="text-slate-500 text-xs">
                        {new Date(trade.blockTime * 1000).toLocaleTimeString()}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          {/* Trade card */}
          {market.status === 'Active' && !isExpired && (
            <div className="bg-slate-800/60 border border-slate-700 rounded-2xl p-5">
              <h3 className="text-white font-semibold mb-4">Trade</h3>
              <div className="grid grid-cols-2 gap-2 mb-4">
                <button
                  onClick={() => {
                    setActiveOutcomeTab(0);
                    setBuyModalOpen(true);
                  }}
                  className="bg-green-600 hover:bg-green-500 text-white font-bold py-3 rounded-xl text-sm transition-colors"
                >
                  Buy YES
                </button>
                <button
                  onClick={() => {
                    setActiveOutcomeTab(1);
                    setBuyModalOpen(true);
                  }}
                  className="bg-red-600 hover:bg-red-500 text-white font-bold py-3 rounded-xl text-sm transition-colors"
                >
                  Buy NO
                </button>
              </div>
              <p className="text-slate-500 text-xs text-center">
                {market.protocolFeeBps + market.creatorFeeBps} bps total fee
              </p>
            </div>
          )}

          {/* Resolved banner */}
          {market.status === 'Resolved' && (
            <div
              className={`border rounded-2xl p-5 text-center ${
                market.winningOutcome === 0
                  ? 'bg-green-900/20 border-green-800'
                  : 'bg-red-900/20 border-red-800'
              }`}
            >
              <div className="text-2xl font-black text-white mb-1">
                {market.winningOutcome === 0 ? 'YES' : 'NO'} WON
              </div>
              <div className="text-slate-400 text-sm">
                Resolved on{' '}
                {new Date(market.resolvedTs.toNumber() * 1000).toLocaleDateString()}
              </div>
            </div>
          )}

          {/* User position */}
          {position && !position.redeemed && (
            <div className="bg-slate-800/60 border border-slate-700 rounded-2xl p-5">
              <h3 className="text-white font-semibold mb-3 text-sm">Your Position</h3>
              <div className="space-y-2 mb-4">
                {position.yesShares.gtn(0) && (
                  <div className="flex justify-between text-sm">
                    <span className="text-green-400">YES Shares</span>
                    <span className="text-white">
                      {(position.yesShares.toNumber() / LAMPORTS_PER_SOL).toFixed(4)}
                    </span>
                  </div>
                )}
                {position.noShares.gtn(0) && (
                  <div className="flex justify-between text-sm">
                    <span className="text-red-400">NO Shares</span>
                    <span className="text-white">
                      {(position.noShares.toNumber() / LAMPORTS_PER_SOL).toFixed(4)}
                    </span>
                  </div>
                )}
              </div>

              {canRedeem && (
                <button
                  onClick={() => redeemMutation.mutate({ market })}
                  disabled={redeemMutation.isPending}
                  className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-2.5 rounded-xl text-sm transition-colors disabled:opacity-50"
                >
                  {redeemMutation.isPending ? 'Redeeming...' : 'Redeem Winnings'}
                </button>
              )}

              {position.redeemed && (
                <div className="text-center text-slate-500 text-sm">
                  Already redeemed
                </div>
              )}
            </div>
          )}

          {/* Market details */}
          <div className="bg-slate-800/40 border border-slate-700 rounded-2xl p-5">
            <h3 className="text-white font-semibold mb-3 text-sm">Market Details</h3>
            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Creator</span>
                <span className="text-white font-mono text-xs">
                  {market.creator.toBase58().slice(0, 8)}...
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">LMSR b</span>
                <span className="text-white">
                  {(market.lmsrB.toNumber() / LAMPORTS_PER_SOL).toFixed(0)} SOL
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Creator Fee</span>
                <span className="text-white">{market.creatorFeeBps / 100}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Protocol Fee</span>
                <span className="text-white">{market.protocolFeeBps / 100}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Trades</span>
                <span className="text-white">
                  {market.tradeCount.toNumber().toLocaleString()}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Buy Modal */}
      <BuySharesModal
        market={market}
        isOpen={buyModalOpen}
        onClose={() => setBuyModalOpen(false)}
      />
    </div>
  );
}
