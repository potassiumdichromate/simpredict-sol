// app/src/components/BuySharesModal.tsx

'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { Market } from '../types';
import { useQuote, useBuyShares } from '../hooks/useMarket';
import {
  solToLamports,
  addSlippage,
  formatSOL,
  priceUnitsToPercent,
} from '../lib/lmsr';
import { DEFAULT_SLIPPAGE_BPS, LAMPORTS_PER_SOL } from '../lib/constants';

interface BuySharesModalProps {
  market: Market;
  isOpen: boolean;
  onClose: () => void;
}

type OutcomeTab = 'YES' | 'NO';

export function BuySharesModal({ market, isOpen, onClose }: BuySharesModalProps) {
  const { connected } = useWallet();
  const [activeTab, setActiveTab] = useState<OutcomeTab>('YES');
  const [solInput, setSolInput] = useState<string>('');
  const [slippageBps, setSlippageBps] = useState(DEFAULT_SLIPPAGE_BPS);
  const [showSlippage, setShowSlippage] = useState(false);

  const outcome: 0 | 1 = activeTab === 'YES' ? 0 : 1;
  const solAmount = parseFloat(solInput) || 0;

  const quote = useQuote(market, outcome, solAmount);
  const buyMutation = useBuyShares();

  const yesPrice = priceUnitsToPercent(market.lastYesPrice);
  const noPrice = 100 - yesPrice;

  const handleBuy = useCallback(async () => {
    if (!quote || !connected) return;

    const sharesAmount = solToLamports(solAmount);
    const maxCost = addSlippage(quote.totalCost, slippageBps);

    try {
      await buyMutation.mutateAsync({
        market,
        outcome,
        sharesAmount,
        maxCostLamports: maxCost,
      });
      setSolInput('');
      onClose();
    } catch (_err) {
      // Error handled in mutation
    }
  }, [quote, connected, solAmount, slippageBps, buyMutation, market, outcome, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Overlay */}
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md mx-4 p-6 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-white font-bold text-lg">Trade Shares</h2>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white transition-colors text-xl w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-800"
          >
            x
          </button>
        </div>

        {/* Market name */}
        <p className="text-slate-400 text-sm mb-5 line-clamp-2">{market.name}</p>

        {/* YES/NO Tabs */}
        <div className="grid grid-cols-2 gap-2 mb-6 bg-slate-800 rounded-xl p-1">
          <button
            onClick={() => setActiveTab('YES')}
            className={`py-2.5 rounded-lg text-sm font-semibold transition-all duration-200 ${
              activeTab === 'YES'
                ? 'bg-green-600 text-white shadow-lg'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            YES {yesPrice.toFixed(1)}¢
          </button>
          <button
            onClick={() => setActiveTab('NO')}
            className={`py-2.5 rounded-lg text-sm font-semibold transition-all duration-200 ${
              activeTab === 'NO'
                ? 'bg-red-600 text-white shadow-lg'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            NO {noPrice.toFixed(1)}¢
          </button>
        </div>

        {/* Amount Input */}
        <div className="mb-4">
          <label className="text-slate-400 text-xs mb-2 block">Amount (SOL)</label>
          <div className="relative">
            <input
              type="number"
              value={solInput}
              onChange={(e) => setSolInput(e.target.value)}
              placeholder="0.00"
              min="0.001"
              step="0.001"
              className="w-full bg-slate-800 border border-slate-600 rounded-xl px-4 py-3 text-white text-lg font-mono focus:outline-none focus:border-indigo-500 pr-16"
            />
            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 text-sm font-medium">
              SOL
            </span>
          </div>
          {/* Quick amounts */}
          <div className="flex gap-2 mt-2">
            {[0.1, 0.5, 1, 5].map((amt) => (
              <button
                key={amt}
                onClick={() => setSolInput(amt.toString())}
                className="flex-1 text-xs py-1 rounded-lg bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-white transition-colors"
              >
                {amt}
              </button>
            ))}
          </div>
        </div>

        {/* Quote Display */}
        {quote && solAmount > 0 && !quote.insufficientLiquidity && (
          <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-4 mb-4 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-slate-400">Shares</span>
              <span className="text-white font-medium">
                {(solAmount * LAMPORTS_PER_SOL / (quote.rawCost.toNumber() / solAmount / LAMPORTS_PER_SOL)).toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-slate-400">Price per share</span>
              <span className="text-white font-medium">
                {(quote.pricePerShare / LAMPORTS_PER_SOL * 100).toFixed(2)}¢
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-slate-400">Fee</span>
              <span className="text-white font-medium">
                {formatSOL(quote.fee)} SOL
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-slate-400">Price impact</span>
              <span
                className={`font-medium ${
                  quote.priceImpactBps > 500 ? 'text-red-400' : 'text-white'
                }`}
              >
                {(quote.priceImpactBps / 100).toFixed(2)}%
              </span>
            </div>
            <div className="pt-2 border-t border-slate-700 flex justify-between">
              <span className="text-slate-300 font-medium">Total Cost</span>
              <span className="text-white font-bold">
                {formatSOL(quote.totalCost)} SOL
              </span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-slate-500">Avg YES price after</span>
              <span className="text-slate-300">
                {quote.yesPriceAfter.toFixed(1)}¢
              </span>
            </div>
          </div>
        )}

        {quote?.insufficientLiquidity && (
          <div className="bg-red-900/20 border border-red-800 rounded-xl p-3 mb-4 text-red-400 text-sm text-center">
            Insufficient liquidity for this trade size
          </div>
        )}

        {/* Slippage Settings */}
        <div className="mb-4">
          <button
            onClick={() => setShowSlippage(!showSlippage)}
            className="text-slate-400 text-xs hover:text-slate-300 flex items-center gap-1"
          >
            Slippage: {(slippageBps / 100).toFixed(1)}%
            <span className="text-slate-600">{showSlippage ? 'v' : '>'}</span>
          </button>
          {showSlippage && (
            <div className="flex gap-2 mt-2">
              {[50, 100, 200, 500].map((bps) => (
                <button
                  key={bps}
                  onClick={() => setSlippageBps(bps)}
                  className={`flex-1 text-xs py-1 rounded-lg transition-colors ${
                    slippageBps === bps
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                  }`}
                >
                  {(bps / 100).toFixed(1)}%
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Buy Button */}
        {connected ? (
          <button
            onClick={handleBuy}
            disabled={
              !quote ||
              solAmount <= 0 ||
              buyMutation.isPending ||
              quote.insufficientLiquidity
            }
            className={`w-full py-3.5 rounded-xl font-bold text-sm transition-all duration-200 ${
              activeTab === 'YES'
                ? 'bg-green-600 hover:bg-green-500 disabled:bg-green-900/50'
                : 'bg-red-600 hover:bg-red-500 disabled:bg-red-900/50'
            } text-white disabled:text-slate-500 disabled:cursor-not-allowed`}
          >
            {buyMutation.isPending
              ? 'Confirming...'
              : `Buy ${activeTab} Shares`}
          </button>
        ) : (
          <button className="w-full py-3.5 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white transition-colors">
            Connect Wallet
          </button>
        )}

        <p className="text-slate-500 text-xs text-center mt-3">
          Trades are final. Verify details before confirming.
        </p>
      </div>
    </div>
  );
}
