// scripts/initialize-protocol.ts
// Initialize the SimPredict protocol on-chain

import * as anchor from '@coral-xyz/anchor';
import { Program, web3, BN } from '@coral-xyz/anchor';
import { PublicKey, Keypair, Connection } from '@solana/web3.js';
import * as fs from 'fs';
import * as path from 'path';

// Parse CLI args
const args = process.argv.slice(2);
const getArg = (flag: string): string | undefined => {
  const idx = args.indexOf(flag);
  return idx !== -1 ? args[idx + 1] : undefined;
};

const CLUSTER = getArg('--cluster') || 'devnet';
const KEYPAIR_PATH = getArg('--keypair') || `${process.env.HOME}/.config/solana/id.json`;

const RPC_URLS: Record<string, string> = {
  localnet: 'http://127.0.0.1:8899',
  devnet: 'https://api.devnet.solana.com',
  'mainnet-beta': 'https://api.mainnet-beta.solana.com',
};

async function main(): Promise<void> {
  console.log(`Initializing SimPredict protocol on ${CLUSTER}...`);

  // Load deployer keypair
  const keypairData = JSON.parse(fs.readFileSync(KEYPAIR_PATH, 'utf-8'));
  const authority = Keypair.fromSecretKey(Uint8Array.from(keypairData));
  console.log(`Authority: ${authority.publicKey.toBase58()}`);

  // Setup provider
  const connection = new Connection(RPC_URLS[CLUSTER] || RPC_URLS.devnet, 'confirmed');
  const wallet = new anchor.Wallet(authority);
  const provider = new anchor.AnchorProvider(connection, wallet, {
    commitment: 'confirmed',
    preflightCommitment: 'confirmed',
  });
  anchor.setProvider(provider);

  // Load IDL and program
  const idlPath = path.join(__dirname, '../target/idl/simpredict.json');
  if (!fs.existsSync(idlPath)) {
    throw new Error(`IDL not found at ${idlPath}. Run 'anchor build' first.`);
  }

  const idl = JSON.parse(fs.readFileSync(idlPath, 'utf-8'));
  const programId = new PublicKey(idl.address || 'SiMPrEdXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX');
  const program = new Program(idl, provider);

  // Derive PDAs
  const [protocolPDA] = PublicKey.findProgramAddressSync(
    [Buffer.from('protocol')],
    programId
  );
  const [feeVaultPDA] = PublicKey.findProgramAddressSync(
    [Buffer.from('fee_vault')],
    programId
  );

  console.log(`Protocol PDA: ${protocolPDA.toBase58()}`);
  console.log(`Fee Vault PDA: ${feeVaultPDA.toBase58()}`);

  // Check if already initialized
  const existing = await connection.getAccountInfo(protocolPDA);
  if (existing) {
    console.log('Protocol already initialized, skipping...');
    return;
  }

  // Multisig configuration
  // In production, use real committee member pubkeys
  const multisigMembers = [
    authority.publicKey, // Add real committee members here
  ];

  const params = {
    protocolFeeBps: 200,  // 2%
    marketFeeBps: 100,    // 1%
    multisigMembers,
    multisigThreshold: 1, // 1-of-1 for testing; use 3+ for production
  };

  console.log('Initializing protocol with params:', {
    ...params,
    multisigMembers: params.multisigMembers.map(m => m.toBase58()),
  });

  try {
    const tx = await (program.methods as any)
      .initializeProtocol(params)
      .accounts({
        protocol: protocolPDA,
        feeVault: feeVaultPDA,
        authority: authority.publicKey,
        systemProgram: web3.SystemProgram.programId,
      })
      .signers([authority])
      .rpc();

    console.log(`Protocol initialized! Transaction: ${tx}`);
    console.log(`Explorer: https://explorer.solana.com/tx/${tx}?cluster=${CLUSTER}`);
  } catch (err: unknown) {
    if (err instanceof Error && err.message.includes('already in use')) {
      console.log('Protocol account already exists');
    } else {
      throw err;
    }
  }
}

main()
  .then(() => {
    console.log('Done!');
    process.exit(0);
  })
  .catch((err) => {
    console.error('Error:', err);
    process.exit(1);
  });
