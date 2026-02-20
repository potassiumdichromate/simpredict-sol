// app/src/hooks/useWallet.ts

'use client';

import { useWallet as useSolanaWallet, useConnection } from '@solana/wallet-adapter-react';
import { useCallback, useEffect, useState } from 'react';
import { LAMPORTS_PER_SOL } from '../lib/constants';

export interface UseWalletReturn {
  connected: boolean;
  connecting: boolean;
  publicKey: string | null;
  balance: number | null;
  refreshBalance: () => Promise<void>;
  disconnect: () => Promise<void>;
  shortAddress: string | null;
}

export function useWallet(): UseWalletReturn {
  const { connected, connecting, publicKey, disconnect, wallet } = useSolanaWallet();
  const { connection } = useConnection();
  const [balance, setBalance] = useState<number | null>(null);

  const refreshBalance = useCallback(async () => {
    if (!publicKey || !connected) {
      setBalance(null);
      return;
    }
    try {
      const lamports = await connection.getBalance(publicKey);
      setBalance(lamports / LAMPORTS_PER_SOL);
    } catch (err) {
      console.error('Failed to fetch balance:', err);
    }
  }, [publicKey, connected, connection]);

  useEffect(() => {
    if (connected && publicKey) {
      refreshBalance();
    } else {
      setBalance(null);
    }
  }, [connected, publicKey, refreshBalance]);

  // Subscribe to balance changes
  useEffect(() => {
    if (!publicKey || !connected) return;

    const subscriptionId = connection.onAccountChange(
      publicKey,
      (accountInfo) => {
        setBalance(accountInfo.lamports / LAMPORTS_PER_SOL);
      },
      'confirmed'
    );

    return () => {
      connection.removeAccountChangeListener(subscriptionId);
    };
  }, [publicKey, connected, connection]);

  const shortAddress = publicKey
    ? `${publicKey.toBase58().slice(0, 4)}...${publicKey.toBase58().slice(-4)}`
    : null;

  return {
    connected,
    connecting,
    publicKey: publicKey?.toBase58() ?? null,
    balance,
    refreshBalance,
    disconnect: async () => {
      await disconnect();
      setBalance(null);
    },
    shortAddress,
  };
}
