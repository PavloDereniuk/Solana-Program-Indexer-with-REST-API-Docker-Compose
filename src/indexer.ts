import { cfg } from './cfg'
import { log } from './logger'
import { fetchSigs, fetchTxBatch } from './rpc'
import { decodeTx, getSigners, initDecoder } from './decoder'
import { insertTxnBatch, getCheckpoint, saveCheckpoint } from './db'
import { loadIdl } from './idl'
import { TxnRecord, DecodedIx } from './types'

let running = false

export async function startIndexer() {
  const idl = await loadIdl(cfg.idlPath)
  initDecoder(idl, cfg.programId)

  running = true
  const mode = cfg.slotFrom || cfg.slotTo ? 'bounded' : 'continuous'
  log.info({
    programId: cfg.programId, mode,
    slotFrom: cfg.slotFrom, slotTo: cfg.slotTo, untilSig: cfg.untilSig?.slice(0, 8),
  }, 'indexer started')

  while (running) {
    try {
      const done = await indexBatch()
      if (done) {
        log.info('reached end of specified range, stopping')
        running = false
        break
      }
    } catch (e: any) {
      log.error({ err: e.message }, 'indexer loop error, sleeping 10s')
      await sleep(10_000)
    }
    await sleep(1_000)
  }
}

export function stopIndexer() {
  running = false
  log.info('indexer stopping')
}

// returns true when we've hit the end of a bounded range
async function indexBatch(): Promise<boolean> {
  const checkpoint = await getCheckpoint()
  const before = checkpoint.lastSig ?? undefined

  log.info({ before: before?.slice(0, 8), lastSlot: checkpoint.lastSlot }, 'fetching sigs')

  const sigs = await fetchSigs(cfg.programId, { before, until: cfg.untilSig })
  if (sigs.length === 0) {
    if (cfg.slotFrom || cfg.slotTo || cfg.untilSig) {
      return true // bounded mode, we're done
    }
    log.info('no new sigs, waiting')
    await sleep(5_000)
    return false
  }

  // sigs come newest-first, we process oldest-first for checkpoint consistency
  let ordered = [...sigs].reverse()

  // filter by slot range if specified
  if (cfg.slotFrom) {
    ordered = ordered.filter(s => (s.slot ?? 0) >= cfg.slotFrom!)
  }
  if (cfg.slotTo) {
    ordered = ordered.filter(s => (s.slot ?? Infinity) <= cfg.slotTo!)
  }

  // if slotTo filter removed everything, we've gone past our range
  if (ordered.length === 0 && cfg.slotTo) {
    const maxSlot = Math.max(...sigs.map(s => s.slot ?? 0))
    if (maxSlot > cfg.slotTo) return true
    // otherwise just nothing matched this batch, keep going
    if (sigs.length > 0) {
      await saveCheckpoint(sigs[sigs.length - 1].signature, sigs[sigs.length - 1].slot ?? 0)
    }
    return false
  }

  if (ordered.length === 0) return false

  const sigStrs = ordered.map(s => s.signature)
  log.info({ count: sigStrs.length, oldest: sigStrs[0].slice(0, 8), newest: sigStrs[sigStrs.length - 1].slice(0, 8) }, 'fetching txns')

  const txMap = await fetchTxBatch(sigStrs)

  const txns: TxnRecord[] = []
  const allIxs: DecodedIx[] = []

  for (const sig of sigStrs) {
    const tx = txMap.get(sig)
    if (!tx) continue

    const signers = getSigners(tx)
    txns.push({
      sig,
      slot: tx.slot,
      blockTime: tx.blockTime ? new Date(tx.blockTime * 1000) : null,
      err: tx.meta?.err ?? null,
      fee: tx.meta?.fee ?? 0,
      signers,
    })

    const decoded = decodeTx(sig, tx)
    allIxs.push(...decoded)
  }

  if (txns.length > 0) {
    await insertTxnBatch(txns, allIxs)

    const lastTx = txns[0]
    await saveCheckpoint(lastTx.sig, lastTx.slot)

    log.info({
      inserted: txns.length,
      ixs: allIxs.length,
      slot: lastTx.slot,
    }, 'batch done')
  }

  return false
}

// TODO(perf): batch RPC calls with getMultipleTransactions when available

function sleep(ms: number) { return new Promise(r => setTimeout(r, ms)) }
