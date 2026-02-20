// scripts/create-test-market.ts
// Create a test market on devnet for development

import * as anchor from '@coral-xyz/anchor';
import { Program, web3, BN } from '@coral-xyz/anchor';
import { PublicKey, Keypair, Connection, LAMPORTS_PER_SOL } from '@solana/web3.js';
import * as fs from 'fs';
import * as path from 'path';

const CLUSTER = process.argv[2] || 'devnet';
const KEYPAIR_PATH = process.argv[3] || `${process.env.HOME}/.config/solana/id.json`;

const RPC_URLS: Record<string, string> = {
  localnet: 'http://127.0.0.1:8899',
  devnet: 'https://api.devnet.solana.com',
  'mainnet-beta': 'https://api.mainnet-beta.solana.com',
};

// BTC/USD Pyth price feed (devnet)
const BTC_USD_FEED_DEVNET = new PublicKey('4cSM2e6rvbGQUFiJbqytoVMi5GgghSMr8LwVrT9VPSPo');

async function main(): Promise<void> {
  console.log(`Creating test market on ${CLUSTER}...`);

  // Load creator keypair
  const keypairData = JSON.parse(fs.readFileSync(KEYPAIR_PATH, 'utf-8'));
  const creator = Keypair.fromSecretKey(Uint8Array.from(keypairData));
  console.log(`Creator: ${creator.publicKey.toBase58()}`);

  const connection = new Connection(RPC_URLS[CLUSTER] || RPC_URLS.devnet, 'confirmed');
  const wallet = new anchor.Wallet(creator);
  const provider = new anchor.AnchorProvider(connection, wallet, { commitment: 'confirmed' });
  anchor.setProvider(provider);

  // Load program
  const idlPath = path.join(__dirname, '../target/idl/simpredict.json');
  const idl = JSON.parse(fs.readFileSync(idlPath, 'utf-8'));
  const programId = new PublicKey(idl.address || 'SiMPrEdXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX');
  const program = new Program(idl, provider);

  // Get protocol to find current market count
  const [protocolPDA] = PublicKey.findProgramAddressSync(
    [Buffer.from('protocol')],
    programId
  );
  const [feeVaultPDA] = PublicKey.findProgramAddressSync(
    [Buffer.from('fee_vault')],
    programId
  );

  const protocolAccount = await (program.account as any).protocol.fetch(protocolPDA);
  const marketId = protocolAccount.totalMarkets;
  console.log(`Creating market ID: ${marketId}`);

  // Derive market PDAs
  const [marketPDA] = PublicKey.findProgramAddressSync(
    [
      Buffer.from('market'),
      creator.publicKey.toBuffer(),
      marketId.toArrayLike(Buffer, 'le', 8),
    ],
    programId
  );

  const [marketVaultPDA] = PublicKey.findProgramAddressSync(
    [Buffer.from('market_vault'), marketPDA.toBuffer()],
    programId
  );

  console.log(`Market PDA: ${marketPDA.toBase58()}`);
  console.log(`Market Vault: ${marketVaultPDA.toBase58()}`);

  // Market parameters
  const now = Math.floor(Date.now() / 1000);
  const thirtyDaysFromNow = now + 30 * 24 * 60 * 60;

  const params = {
    name: 'Will BTC exceed $100,000 by March 31, 2025?',
    description: 'Resolves YES if BTC/USD price on Pyth >= $100,000 at or before March 31, 2025 00:00 UTC.',
    resolutionType: 0,                                    // OraclePrice
    expiryTs: new BN(thirtyDaysFromNow),
    lmsrB: new BN(100 * LAMPORTS_PER_SOL),               // 100 SOL liquidity
    creatorFeeBps: 100,                                   // 1%
    oracleFeed: BTC_USD_FEED_DEVNET,
    priceComparison: 0,                                   // GTE
    strikePrice: new BN(100_000 * 100_000_000),           // $100k * 10^8
    multisigMembers: [],
    multisigThreshold: 0,
    initialLiquidity: new BN(10 * LAMPORTS_PER_SOL),     // 10 SOL initial liquidity
  };

  console.log('Creating market with params:', {
    ...params,
    expiryTs: params.expiryTs.toString(),
    lmsrB: `${params.lmsrB.toNumber() / LAMPORTS_PER_SOL} SOL`,
    initialLiquidity: `${params.initialLiquidity.toNumber() / LAMPORTS_PER_SOL} SOL`,
    oracleFeed: params.oracleFeed.toBase58(),
  });

  const tx = await (program.methods as any)
    .createMarket(params)
    .accounts({
      protocol: protocolPDA,
      market: marketPDA,
      marketVault: marketVaultPDA,
      feeVault: feeVaultPDA,
      creator: creator.publicKey,
      systemProgram: web3.SystemProgram.programId,
    })
    .signers([creator])
    .rpc();

  console.log(`Market created! Transaction: ${tx}`);
  console.log(`Market: ${marketPDA.toBase58()}`);
  console.log(`Explorer: https://explorer.solana.com/tx/${tx}?cluster=${CLUSTER}`);

  // Also create a political market
  const marketId2 = new BN(marketId.toNumber() + 1);
  const [marketPDA2] = PublicKey.findProgramAddressSync(
    [
      Buffer.from('market'),
      creator.publicKey.toBuffer(),
      marketId2.toArrayLike(Buffer, 'le', 8),
    ],
    programId
  );
  const [marketVaultPDA2] = PublicKey.findProgramAddressSync(
    [Buffer.from('market_vault'), marketPDA2.toBuffer()],
    programId
  );

  const politicalParams = {
    name: 'Will there be a US Federal Reserve rate cut in Q1 2025?',
    description: 'Resolves YES if FOMC announces a rate cut >= 25bps in Jan/Feb/Mar 2025.',
    resolutionType: 1, // Multisig
    expiryTs: new BN(thirtyDaysFromNow),
    lmsrB: new BN(50 * LAMPORTS_PER_SOL),
    creatorFeeBps: 150,
    oracleFeed: PublicKey.default,
    priceComparison: 0,
    strikePrice: new BN(0),
    multisigMembers: [creator.publicKey], // In production: use committee members
    multisigThreshold: 1,
    initialLiquidity: new BN(5 * LAMPORTS_PER_SOL),
  };

  const tx2 = await (program.methods as any)
    .createMarket(politicalParams)
    .accounts({
      protocol: protocolPDA,
      market: marketPDA2,
      marketVault: marketVaultPDA2,
      feeVault: feeVaultPDA,
      creator: creator.publicKey,
      systemProgram: web3.SystemProgram.programId,
    })
    .signers([creator])
    .rpc();

  console.log(`Political market created! Transaction: ${tx2}`);
  console.log(`Market: ${marketPDA2.toBase58()}`);

  console.log('\nTest markets created successfully!');
  console.log('Seed your indexer DB with: psql -d simpredict -f db/seeds/001_test_markets.sql');
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
