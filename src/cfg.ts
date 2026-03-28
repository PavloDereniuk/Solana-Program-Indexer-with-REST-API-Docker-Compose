import 'dotenv/config'

export const cfg = {
  rpcUrl: process.env.RPC_URL || 'https://api.mainnet-beta.solana.com',
  programId: process.env.PROGRAM_ID || 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4',
  databaseUrl: process.env.DATABASE_URL || 'postgres://indexer:indexer@localhost:5432/solana_indexer',
  port: parseInt(process.env.PORT || '3000', 10),
  // .json file path or on-chain address (base58)
  idlPath: process.env.IDL_PATH || './idl/jupiter_v6.json',
  // how many sigs to pull per getSignaturesForAddress call
  batchSize: parseInt(process.env.BATCH_SIZE || '100', 10),
  // concurrent tx fetches
  concurrency: parseInt(process.env.CONCURRENCY || '5', 10),
  // optional slot range to index -- leave empty for continuous mode
  slotFrom: process.env.SLOT_FROM ? parseInt(process.env.SLOT_FROM, 10) : undefined,
  slotTo: process.env.SLOT_TO ? parseInt(process.env.SLOT_TO, 10) : undefined,
  // optional: stop indexing when we reach this sig (for bounded runs)
  untilSig: process.env.UNTIL_SIG || undefined,
}
