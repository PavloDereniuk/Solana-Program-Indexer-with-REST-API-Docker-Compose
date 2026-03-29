import { Connection, PublicKey, ConfirmedSignatureInfo, VersionedTransactionResponse } from '@solana/web3.js'
import { cfg } from './cfg'
import { log } from './logger'

export const conn = new Connection(cfg.rpcUrl, {
  commitment: 'confirmed',
})

const MAX_RETRIES = 5
const BASE_DELAY = 2000

async function withRetry<T>(fn: () => Promise<T>, label: string): Promise<T> {
  let lastErr: Error | null = null
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      return await fn()
    } catch (e: any) {
      lastErr = e
      const isRateLimit = e?.message?.includes('429') || e?.status === 429
      const delay = BASE_DELAY * Math.pow(2, attempt)
      if (isRateLimit) {
        log.warn({ attempt, delay }, `rate limited on ${label}, backing off`)
      } else {
        log.warn({ attempt, err: e.message }, `${label} failed, retry in ${delay}ms`)
      }
      await sleep(delay)
    }
  }
  throw lastErr ?? new Error(`${label}: all retries exhausted`)
}

function sleep(ms: number) { return new Promise(r => setTimeout(r, ms)) }

export async function fetchSigs(
  programId: string,
  opts?: { before?: string; until?: string; limit?: number }
): Promise<ConfirmedSignatureInfo[]> {
  const limit = opts?.limit ?? cfg.batchSize
  return withRetry(
    () => conn.getSignaturesForAddress(
      new PublicKey(programId),
      { before: opts?.before, until: opts?.until, limit },
      'confirmed'
    ),
    'fetchSigs'
  )
}

export async function fetchTx(sig: string): Promise<VersionedTransactionResponse | null> {
  return withRetry(
    () => conn.getTransaction(sig, {
      maxSupportedTransactionVersion: 0,
      commitment: 'confirmed',
    }),
    `fetchTx(${sig.slice(0, 8)}..)`
  )
}

// fetch multiple txns with concurrency limit
export async function fetchTxBatch(sigs: string[], concurrency = cfg.concurrency): Promise<Map<string, VersionedTransactionResponse>> {
  const results = new Map<string, VersionedTransactionResponse>()
  const queue = [...sigs]

  const workers = Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
    while (queue.length > 0) {
      const sig = queue.shift()!
      try {
        const tx = await fetchTx(sig)
        if (tx) results.set(sig, tx)
      } catch (e: any) {
        log.error({ sig: sig.slice(0, 8), err: e.message }, 'failed to fetch tx, skipping')
      }
      // throttle to avoid rate limits on public RPCs
      await sleep(3000)
    }
  })

  await Promise.all(workers)
  return results
}
