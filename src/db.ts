import { Pool } from 'pg'
import { cfg } from './cfg'
import { log } from './logger'

export const pool = new Pool({ connectionString: cfg.databaseUrl })

pool.on('error', (err) => {
  log.error({ err }, 'pg pool error')
})

export async function query<T = any>(sql: string, params?: any[]): Promise<T[]> {
  const res = await pool.query(sql, params)
  return res.rows as T[]
}

export async function queryOne<T = any>(sql: string, params?: any[]): Promise<T | null> {
  const rows = await query<T>(sql, params)
  return rows[0] ?? null
}

// batch insert txns + instructions in a single transaction
export async function insertTxnBatch(
  txns: Array<{
    sig: string; slot: number; blockTime: Date | null;
    err: any; fee: number; signers: string[]; raw?: any;
  }>,
  instructions: Array<{
    txSig: string; ixIndex: number; programId: string;
    ixName: string | null; ixData: any; accounts: string[];
    isInner: boolean;
  }>
) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    for (const tx of txns) {
      await client.query(
        `INSERT INTO transactions (sig, slot, block_time, err, fee, signers, raw)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (sig) DO NOTHING`,
        [tx.sig, tx.slot, tx.blockTime, JSON.stringify(tx.err), tx.fee, tx.signers, tx.raw ? JSON.stringify(tx.raw) : null]
      )
    }

    for (const ix of instructions) {
      await client.query(
        `INSERT INTO instructions (tx_sig, ix_index, program_id, ix_name, ix_data, accounts, is_inner)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [ix.txSig, ix.ixIndex, ix.programId, ix.ixName, JSON.stringify(ix.ixData), ix.accounts, ix.isInner]
      )
    }

    await client.query('COMMIT')
  } catch (e) {
    await client.query('ROLLBACK')
    throw e
  } finally {
    client.release()
  }
}

export async function getCheckpoint(): Promise<{ lastSig: string | null; lastSlot: number | null }> {
  const row = await queryOne<{ last_sig: string | null; last_slot: string | null }>(
    'SELECT last_sig, last_slot FROM indexer_state WHERE id = 1'
  )
  return {
    lastSig: row?.last_sig ?? null,
    lastSlot: row?.last_slot ? Number(row.last_slot) : null,
  }
}

export async function saveCheckpoint(sig: string, slot: number) {
  await query(
    `UPDATE indexer_state SET last_sig = $1, last_slot = $2, updated_at = NOW() WHERE id = 1`,
    [sig, slot]
  )
}
