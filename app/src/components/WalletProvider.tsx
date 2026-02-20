// app/src/components/WalletProvider.tsx

'use client';

import React, { useMemo } from 'react';
import { ConnectionProvider, WalletProvider } from '@solana/wallet-adapter-react';
import { WalletModalProvider } from '@solana/wallet-adapter-react-ui';
import { PhantomWalletAdapter } from '@solana/wallet-adapter-phantom';
import { BackpackWalletAdapter } from '@solana/wallet-adapter-backpack';
import { WalletAdapterNetwork } from '@solana/wallet-adapter-base';
import { clusterApiUrl } from '@solana/web3.js';
import { RPC_ENDPOINT, SOLANA_NETWORK } from '../lib/constants';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';

// Import wallet adapter styles
require('@solana/wallet-adapter-react-ui/styles.css');

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      refetchOnWindowFocus: false,
    },
  },
});

interface SimPredictWalletProviderProps {
  children: React.ReactNode;
}

export function SimPredictWalletProvider({ children }: SimPredictWalletProviderProps) {
  const network = SOLANA_NETWORK === 'mainnet-beta'
    ? WalletAdapterNetwork.Mainnet
    : WalletAdapterNetwork.Devnet;

  const endpoint = RPC_ENDPOINT || clusterApiUrl(network);

  const wallets = useMemo(
    () => [
      new PhantomWalletAdapter(),
      new BackpackWalletAdapter(),
    ],
    []
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ConnectionProvider
        endpoint={endpoint}
        config={{
          commitment: 'confirmed',
          wsEndpoint: endpoint.replace('https://', 'wss://').replace('http://', 'ws://'),
        }}
      >
        <WalletProvider wallets={wallets} autoConnect>
          <WalletModalProvider>
            {children}
            <Toaster
              position="bottom-right"
              toastOptions={{
                duration: 5000,
                style: {
                  background: '#1a1a2e',
                  color: '#e2e8f0',
                  border: '1px solid #2d3748',
                  borderRadius: '12px',
                },
                success: {
                  iconTheme: { primary: '#22c55e', secondary: '#1a1a2e' },
                },
                error: {
                  iconTheme: { primary: '#ef4444', secondary: '#1a1a2e' },
                },
              }}
            />
          </WalletModalProvider>
        </WalletProvider>
      </ConnectionProvider>
    </QueryClientProvider>
  );
}
