import { BorshInstructionCoder, Idl } from '@coral-xyz/anchor'
import { PublicKey, VersionedTransactionResponse, MessageCompiledInstruction } from '@solana/web3.js'
import bs58 from 'bs58'
import { DecodedIx } from './types'
import { log } from './logger'
import BN from 'bn.js'

let coder: BorshInstructionCoder | null = null
let targetProgram: string = ''

export function initDecoder(idl: Idl, programId: string) {
  coder = new BorshInstructionCoder(idl)
  targetProgram = programId
}

// recursively convert BN and PublicKey to serializable types
function sanitize(obj: any): any {
  if (obj === null || obj === undefined) return obj
  if (BN.isBN(obj)) return obj.toString()
  if (obj instanceof PublicKey) return obj.toBase58()
  // HACK: web3.js types are busted for v0 txs, sometimes get raw buffers
  if (Buffer.isBuffer(obj)) return obj.toString('hex')
  if (Array.isArray(obj)) return obj.map(sanitize)
  if (typeof obj === 'object') {
    const out: Record<string, any> = {}
    for (const [k, v] of Object.entries(obj)) {
      out[k] = sanitize(v)
    }
    return out
  }
  return obj
}

function getAccountKeys(tx: VersionedTransactionResponse): string[] {
  const msg = tx.transaction.message
  // v0 txs have staticAccountKeys + loaded addresses
  const static_ = msg.getAccountKeys?.({
    accountKeysFromLookups: tx.meta?.loadedAddresses ?? undefined,
  })
  if (static_) {
    return static_.keySegments().flat().map(k => k.toBase58())
  }
  // fallback: legacy
  return (msg as any).accountKeys?.map((k: PublicKey) => k.toBase58()) ?? []
}

function decodeIxData(data: string): { name: string; data: Record<string, any> } | null {
  if (!coder) return null
  try {
    const decoded = coder.decode(data, 'base58')
    if (!decoded) return null
    return { name: decoded.name, data: sanitize(decoded.data) }
    // console.log('decoded ix:', decoded.name, JSON.stringify(decoded.data).slice(0, 200))
  } catch (e) {
    // not every ix belongs to our program, that's fine
    return null
  }
}

export function decodeTx(sig: string, tx: VersionedTransactionResponse): DecodedIx[] {
  const accountKeys = getAccountKeys(tx)
  const msg = tx.transaction.message
  const ixs: DecodedIx[] = []

  // top-level instructions
  const compiled = msg.compiledInstructions ?? (msg as any).instructions ?? []
  for (let i = 0; i < compiled.length; i++) {
    const ix = compiled[i] as MessageCompiledInstruction
    const progId = accountKeys[ix.programIdIndex]
    if (!progId) continue

    const ixAccounts = ix.accountKeyIndexes?.map((idx: number) => accountKeys[idx]) ?? []

    if (progId === targetProgram) {
      // compiled ix data is Uint8Array in v0 txs, need base58 for anchor decoder
      const dataStr = typeof ix.data === 'string' ? ix.data : bs58.encode(Buffer.from(ix.data))
      const decoded = decodeIxData(dataStr)
      ixs.push({
        txSig: sig, ixIndex: i, programId: progId,
        ixName: decoded?.name ?? null, ixData: decoded?.data ?? null,
        accounts: ixAccounts, isInner: false,
      })
    } else {
      ixs.push({
        txSig: sig, ixIndex: i, programId: progId,
        ixName: null, ixData: null,
        accounts: ixAccounts, isInner: false,
      })
    }
  }

  // inner instructions (CPI calls)
  const innerIxs = tx.meta?.innerInstructions ?? []
  for (const inner of innerIxs) {
    for (let j = 0; j < inner.instructions.length; j++) {
      const iix = inner.instructions[j]
      const progId = accountKeys[iix.programIdIndex]
      if (!progId) continue

      const ixAccounts = iix.accounts?.map((idx: number) => accountKeys[idx]) ?? []

      if (progId === targetProgram) {
        const decoded = decodeIxData(iix.data)
        ixs.push({
          txSig: sig, ixIndex: inner.index * 100 + j, programId: progId,
          ixName: decoded?.name ?? null, ixData: decoded?.data ?? null,
          accounts: ixAccounts, isInner: true,
        })
      }
      // skip inner ixs that don't belong to our program -- too noisy
    }
  }

  return ixs
}

export function getSigners(tx: VersionedTransactionResponse): string[] {
  const accountKeys = getAccountKeys(tx)
  const numSigs = tx.transaction.message.header.numRequiredSignatures
  return accountKeys.slice(0, numSigs)
}
