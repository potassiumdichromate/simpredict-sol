// app/src/app/markets/page.tsx

'use client';

import React, { useState } from 'react';
import { useMarkets } from '../../hooks/useMarket';
import { MarketCard } from '../../components/MarketCard';
import { MarketFilter } from '../../types';

const FILTER_OPTIONS: { label: string; value: MarketFilter }[] = [
  { label: 'All Markets', value: 'all' },
  { label: 'Active', value: 'active' },
  { label: 'Expiring Soon', value: 'expiring-soon' },
  { label: 'Resolved', value: 'resolved' },
];

const SORT_OPTIONS = [
  { label: 'Volume', value: 'volume' },
  { label: 'Newest', value: 'created' },
  { label: 'Expiry', value: 'expiry' },
  { label: 'Liquidity', value: 'liquidity' },
];

export default function MarketsPage() {
  const [filter, setFilter] = useState<MarketFilter>('active');
  const [sort, setSort] = useState('volume');
  const [search, setSearch] = useState('');

  const { data: markets, isLoading, error } = useMarkets(filter);

  const filteredMarkets = (markets ?? []).filter((m) =>
    search.trim() === '' ||
    m.name.toLowerCase().includes(search.toLowerCase()) ||
    m.description.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Page header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white mb-2">Prediction Markets</h1>
        <p className="text-slate-400">
          Trade on real-world outcomes. All markets settle in SOL.
        </p>
      </div>

      {/* Controls */}
      <div className="flex flex-col sm:flex-row gap-4 mb-8">
        {/* Search */}
        <div className="flex-1">
          <input
            type="text"
            placeholder="Search markets..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-sm"
          />
        </div>

        {/* Filter tabs */}
        <div className="flex bg-slate-800 rounded-xl p-1 gap-1">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              onClick={() => setFilter(opt.value)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                filter === opt.value
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Sort */}
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-slate-300 text-sm focus:outline-none focus:border-indigo-500"
        >
          {SORT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              Sort: {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* Market count */}
      {!isLoading && !error && (
        <p className="text-slate-500 text-sm mb-5">
          {filteredMarkets.length} market{filteredMarkets.length !== 1 ? 's' : ''}
        </p>
      )}

      {/* Content */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="bg-slate-800/60 border border-slate-700 rounded-2xl p-5 animate-pulse"
            >
              <div className="h-4 bg-slate-700 rounded mb-3 w-3/4" />
              <div className="h-3 bg-slate-700 rounded mb-6 w-1/2" />
              <div className="h-2 bg-slate-700 rounded mb-2" />
              <div className="h-2 bg-slate-700 rounded mb-6 w-4/5" />
              <div className="grid grid-cols-3 gap-3">
                <div className="h-8 bg-slate-700 rounded" />
                <div className="h-8 bg-slate-700 rounded" />
                <div className="h-8 bg-slate-700 rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="text-center py-20">
          <div className="text-red-400 mb-2">Failed to load markets</div>
          <p className="text-slate-500 text-sm">
            Check your connection to the indexer service.
          </p>
        </div>
      ) : filteredMarkets.length === 0 ? (
        <div className="text-center py-20">
          <div className="text-slate-500 text-4xl mb-4">~</div>
          <div className="text-slate-400 mb-2">No markets found</div>
          <p className="text-slate-500 text-sm">
            {search ? 'Try a different search term.' : 'Be the first to create a market!'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredMarkets.map((market) => (
            <MarketCard key={market.publicKey.toBase58()} market={market} />
          ))}
        </div>
      )}
    </div>
  );
}
