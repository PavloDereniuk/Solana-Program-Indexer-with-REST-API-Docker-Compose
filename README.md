# Solana Program Indexer

Indexes transactions for a given Solana program, decodes instructions via Anchor IDL, and exposes them through a REST API.

Built for Jupiter v6 by default but works with any Anchor program that has a published IDL.

## Quick start

```bash
cp .env.example .env
# edit .env with your RPC_URL (mainnet recommended for Jupiter)

docker compose up --build
```

That's it. The indexer starts pulling transactions and the API is available at `http://localhost:3000`.

## Without Docker

```bash
npm install
# make sure postgres is running and DATABASE_URL is set
npm run dev
```

## API

### Health check

```
GET /health
```

```json
{ "status": "ok", "uptime": 42 }
```

### List transactions

```
GET /api/txns
GET /api/txns?ixName=route
GET /api/txns?signer=<pubkey>
GET /api/txns?slotFrom=250000000&slotTo=250100000
GET /api/txns?limit=50&offset=100
```

Returns paginated list of indexed transactions. All filters are optional and can be combined.

### Get single transaction

```
GET /api/txns/:sig
```

Returns transaction details with decoded instructions.

```json
{
  "sig": "5xK...",
  "slot": 250000123,
  "block_time": "2024-01-15T12:00:00.000Z",
  "err": null,
  "fee": "5000",
  "signers": ["So1..."],
  "instructions": [
    {
      "ix_index": 0,
      "program_id": "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4",
      "ix_name": "route",
      "ix_data": { "inAmount": "1000000", "slippageBps": 50 },
      "accounts": ["So1...", "Token..."],
      "is_inner": false
    }
  ]
}
```

## Tests

```bash
npm test
```

Decoder tests run without a database. API tests need postgres running.

## Architecture

```
src/
  index.ts     — entrypoint
  cfg.ts       — env config
  db.ts        — pg pool, query helpers, batch insert
  idl.ts       — IDL loading from file
  decoder.ts   — BorshInstructionCoder wrapper + BN/PublicKey serialization
  indexer.ts   — main indexing loop with checkpoint resume
  rpc.ts       — solana RPC with retry/backoff
  api.ts       — express app
  routes/      — health.ts, txns.ts
```

The indexer pulls signatures via `getSignaturesForAddress`, fetches transactions in parallel (5 concurrent by default), decodes instructions using the Anchor IDL, and stores everything in Postgres. It saves a checkpoint after each batch so it can resume after restart.

## Stack

- TypeScript / Node.js 20
- @coral-xyz/anchor (IDL parsing)
- @solana/web3.js v1 (RPC)
- Express (API)
- PostgreSQL 16 (raw SQL, no ORM)
- pino (logging)
- Docker Compose
