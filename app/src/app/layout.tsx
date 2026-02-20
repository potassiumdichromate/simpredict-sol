// app/src/app/layout.tsx

import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { SimPredictWalletProvider } from '../components/WalletProvider';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });

export const metadata: Metadata = {
  title: 'SimPredict | Solana Prediction Markets',
  description:
    'Trade on real-world outcomes with binary prediction markets powered by Solana. Crypto prices, politics, and more.',
  keywords: ['prediction markets', 'solana', 'defi', 'crypto', 'binary options'],
  authors: [{ name: 'SimPredict Team' }],
  openGraph: {
    title: 'SimPredict | Solana Prediction Markets',
    description: 'Trade binary prediction markets on Solana',
    type: 'website',
    url: 'https://simpredict.io',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'SimPredict',
    description: 'Binary prediction markets on Solana',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="bg-slate-950 text-slate-100 antialiased min-h-screen">
        <SimPredictWalletProvider>
          <div className="flex flex-col min-h-screen">
            <Header />
            <main className="flex-1">{children}</main>
            <Footer />
          </div>
        </SimPredictWalletProvider>
      </body>
    </html>
  );
}

function Header() {
  return (
    <header className="border-b border-slate-800 bg-slate-950/80 backdrop-blur-sm sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <div className="flex items-center gap-8">
            <a href="/" className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
                <span className="text-white font-black text-xs">SP</span>
              </div>
              <span className="text-white font-bold text-lg">SimPredict</span>
            </a>
            <nav className="hidden md:flex gap-6">
              <a href="/markets" className="text-slate-400 hover:text-white text-sm transition-colors">
                Markets
              </a>
              <a href="/portfolio" className="text-slate-400 hover:text-white text-sm transition-colors">
                Portfolio
              </a>
              <a href="/leaderboard" className="text-slate-400 hover:text-white text-sm transition-colors">
                Leaderboard
              </a>
            </nav>
          </div>
          <div className="flex items-center gap-3">
            <WalletButtonPlaceholder />
          </div>
        </div>
      </div>
    </header>
  );
}

function WalletButtonPlaceholder() {
  // In practice, use @solana/wallet-adapter-react-ui WalletMultiButton
  return (
    <button className="bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors">
      Connect Wallet
    </button>
  );
}

function Footer() {
  return (
    <footer className="border-t border-slate-800 py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="text-slate-500 text-sm">
            2024 SimPredict. Built on Solana.
          </p>
          <div className="flex gap-6">
            <a href="/docs" className="text-slate-500 hover:text-slate-300 text-sm transition-colors">
              Docs
            </a>
            <a href="https://github.com/your-org/simpredict" className="text-slate-500 hover:text-slate-300 text-sm transition-colors">
              GitHub
            </a>
            <a href="/terms" className="text-slate-500 hover:text-slate-300 text-sm transition-colors">
              Terms
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
