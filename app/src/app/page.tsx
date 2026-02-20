// app/src/app/page.tsx

import Link from 'next/link';

export default function HomePage() {
  return (
    <div className="min-h-screen">
      {/* Hero */}
      <section className="relative pt-24 pb-20 px-4 text-center overflow-hidden">
        {/* Background glow */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-indigo-600/10 blur-3xl rounded-full" />
          <div className="absolute top-1/3 left-1/3 w-64 h-64 bg-purple-600/10 blur-3xl rounded-full" />
        </div>

        <div className="relative max-w-4xl mx-auto">
          {/* Badge */}
          <div className="inline-flex items-center gap-2 bg-indigo-900/40 border border-indigo-700/50 rounded-full px-4 py-1.5 mb-8">
            <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
            <span className="text-indigo-300 text-sm font-medium">Live on Solana Devnet</span>
          </div>

          {/* Heading */}
          <h1 className="text-5xl md:text-7xl font-black text-white mb-6 leading-tight">
            Predict. Trade.{' '}
            <span className="bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent">
              Win.
            </span>
          </h1>
          <p className="text-slate-400 text-xl max-w-2xl mx-auto mb-10 leading-relaxed">
            Binary prediction markets on Solana. Trade on crypto prices, politics, and real-world
            events with LMSR-powered fair pricing.
          </p>

          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              href="/markets"
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-8 py-4 rounded-xl text-lg transition-all duration-200 hover:scale-105"
            >
              Browse Markets
            </Link>
            <Link
              href="/docs"
              className="bg-slate-800 hover:bg-slate-700 text-white font-bold px-8 py-4 rounded-xl text-lg border border-slate-700 transition-all duration-200"
            >
              Read Docs
            </Link>
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="py-12 border-y border-slate-800">
        <div className="max-w-5xl mx-auto px-4 grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
          {[
            { label: 'Total Volume', value: '$0' },
            { label: 'Active Markets', value: '0' },
            { label: 'Traders', value: '0' },
            { label: 'Resolved Markets', value: '0' },
          ].map((stat) => (
            <div key={stat.label}>
              <div className="text-3xl font-black text-white mb-1">{stat.value}</div>
              <div className="text-slate-500 text-sm">{stat.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section className="py-20 px-4">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-3xl font-bold text-white text-center mb-12">
            Why SimPredict?
          </h2>
          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                title: 'LMSR Pricing',
                description:
                  'Logarithmic Market Scoring Rule ensures always-available liquidity and fair prices without order books.',
                icon: (
                  <div className="w-10 h-10 rounded-xl bg-indigo-900/60 flex items-center justify-center text-indigo-400 font-bold text-lg">
                    L
                  </div>
                ),
              },
              {
                title: 'Dual Resolution',
                description:
                  'Crypto price markets resolve permissionlessly via Pyth oracle. Political markets use a multisig committee.',
                icon: (
                  <div className="w-10 h-10 rounded-xl bg-purple-900/60 flex items-center justify-center text-purple-400 font-bold text-lg">
                    O
                  </div>
                ),
              },
              {
                title: 'On-Chain Settlement',
                description:
                  'All logic runs on Solana. No custodians. SOL collateral locked in program-controlled vaults.',
                icon: (
                  <div className="w-10 h-10 rounded-xl bg-green-900/60 flex items-center justify-center text-green-400 font-bold text-lg">
                    S
                  </div>
                ),
              },
            ].map((feature) => (
              <div
                key={feature.title}
                className="bg-slate-800/40 border border-slate-700 rounded-2xl p-6 hover:border-slate-600 transition-colors"
              >
                <div className="mb-4">{feature.icon}</div>
                <h3 className="text-white font-bold text-lg mb-2">{feature.title}</h3>
                <p className="text-slate-400 text-sm leading-relaxed">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-16 px-4 text-center">
        <div className="max-w-2xl mx-auto">
          <h2 className="text-3xl font-bold text-white mb-4">Ready to predict?</h2>
          <p className="text-slate-400 mb-8">
            Connect your Phantom or Backpack wallet to get started.
          </p>
          <Link
            href="/markets"
            className="bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold px-10 py-4 rounded-xl text-lg transition-all duration-200 inline-block hover:scale-105"
          >
            Start Trading
          </Link>
        </div>
      </section>
    </div>
  );
}
