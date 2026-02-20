// app/src/hooks/useMarket.ts

'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { PublicKey, Transaction, SystemProgram } from '@solana/web3.js';
import BN from 'bn.js';
import { Market, Position, MarketStats, Trade } from '../types';
import { getMarketPDA, getPositionPDA, getMarketVaultPDA } from '../lib/program';
import { INDEXER_URL, LAMPORTS_PER_SOL } from '../lib/constants';
import { getQuote, Quote, solToLamports, addSlippage } from '../lib/lmsr';
import toast from 'react-hot-toast';

// -----------------------------------------------------------------------
// Fetch Hooks
// -----------------------------------------------------------------------

export function useMarkets(filter?: string) {
  return useQuery({
    queryKey: ['markets', filter],
    queryFn: async (): Promise<Market[]> => {
      const params = new URLSearchParams();
      if (filter) params.set('status', filter);
      const res = await fetch(`${INDEXER_URL}/api/markets?${params}`);
      if (!res.ok) throw new Error('Failed to fetch markets');
      return res.json();
    },
    staleTime: 10_000, // 10 seconds
    refetchInterval: 15_000,
  });
}

export function useMarket(marketPubkey: string | null) {
  return useQuery({
    queryKey: ['market', marketPubkey],
    queryFn: async (): Promise<Market> => {
      if (!marketPubkey) throw new Error('No market pubkey');
      const res = await fetch(`${INDEXER_URL}/api/markets/${marketPubkey}`);
      if (!res.ok) throw new Error('Market not found');
      return res.json();
    },
    enabled: !!marketPubkey,
    staleTime: 5_000,
    refetchInterval: 10_000,
  });
}

export function useMarketStats(marketPubkey: string | null, interval = '1D') {
  return useQuery({
    queryKey: ['market-stats', marketPubkey, interval],
    queryFn: async (): Promise<MarketStats> => {
      if (!marketPubkey) throw new Error('No market pubkey');
      const res = await fetch(
        `${INDEXER_URL}/api/markets/${marketPubkey}/stats?interval=${interval}`
      );
      if (!res.ok) throw new Error('Failed to fetch stats');
      return res.json();
    },
    enabled: !!marketPubkey,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}

export function useRecentTrades(marketPubkey: string | null, limit = 50) {
  return useQuery({
    queryKey: ['trades', marketPubkey, limit],
    queryFn: async (): Promise<Trade[]> => {
      if (!marketPubkey) throw new Error('No market pubkey');
      const res = await fetch(
        `${INDEXER_URL}/api/markets/${marketPubkey}/trades?limit=${limit}`
      );
      if (!res.ok) throw new Error('Failed to fetch trades');
      return res.json();
    },
    enabled: !!marketPubkey,
    staleTime: 5_000,
    refetchInterval: 10_000,
  });
}

export function usePosition(marketPubkey: string | null, userPubkey: string | null) {
  return useQuery({
    queryKey: ['position', marketPubkey, userPubkey],
    queryFn: async (): Promise<Position | null> => {
      if (!marketPubkey || !userPubkey) return null;
      const res = await fetch(
        `${INDEXER_URL}/api/positions/${userPubkey}/${marketPubkey}`
      );
      if (res.status === 404) return null;
      if (!res.ok) throw new Error('Failed to fetch position');
      return res.json();
    },
    enabled: !!marketPubkey && !!userPubkey,
    staleTime: 5_000,
    refetchInterval: 10_000,
  });
}

// -----------------------------------------------------------------------
// Quote Hook
// -----------------------------------------------------------------------

export function useQuote(
  market: Market | undefined,
  outcome: 0 | 1,
  solAmount: number
): Quote | null {
  if (!market || solAmount <= 0) return null;

  const sharesAmount = solToLamports(solAmount);

  return getQuote({
    qYes: market.qYes,
    qNo: market.qNo,
    lmsrB: market.lmsrB,
    outcome,
    sharesAmount,
    protocolFeeBps: market.protocolFeeBps,
    creatorFeeBps: market.creatorFeeBps,
  });
}

// -----------------------------------------------------------------------
// Transaction Hooks
// -----------------------------------------------------------------------

export function useBuyShares() {
  const queryClient = useQueryClient();
  const { connection } = useConnection();
  const { publicKey, sendTransaction } = useWallet();

  return useMutation({
    mutationFn: async ({
      market,
      outcome,
      sharesAmount,
      maxCostLamports,
    }: {
      market: Market;
      outcome: 0 | 1;
      sharesAmount: BN;
      maxCostLamports: BN;
    }): Promise<string> => {
      if (!publicKey) throw new Error('Wallet not connected');

      // Note: In production, use the Anchor program client to build the instruction.
      // This is a placeholder showing the transaction structure.
      // Replace with: program.methods.buyShares({...}).accounts({...}).rpc()

      const tx = new Transaction();
      // Add buy_shares instruction here via Anchor program client

      const signature = await sendTransaction(tx, connection);
      await connection.confirmTransaction(signature, 'confirmed');

      toast.success(`Trade confirmed: ${signature.slice(0, 8)}...`);
      return signature;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['market', variables.market.publicKey.toBase58()] });
      queryClient.invalidateQueries({ queryKey: ['position'] });
      queryClient.invalidateQueries({ queryKey: ['trades'] });
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Transaction failed');
    },
  });
}

export function useRedeemShares() {
  const queryClient = useQueryClient();
  const { connection } = useConnection();
  const { publicKey, sendTransaction } = useWallet();

  return useMutation({
    mutationFn: async ({
      market,
    }: {
      market: Market;
    }): Promise<string> => {
      if (!publicKey) throw new Error('Wallet not connected');

      const tx = new Transaction();
      // Add redeem_shares instruction here via Anchor program client

      const signature = await sendTransaction(tx, connection);
      await connection.confirmTransaction(signature, 'confirmed');

      toast.success('Redemption successful!');
      return signature;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['position'] });
      queryClient.invalidateQueries({ queryKey: ['market'] });
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Redemption failed');
    },
  });
}
