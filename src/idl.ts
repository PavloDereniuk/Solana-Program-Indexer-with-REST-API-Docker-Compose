import fs from 'fs'
import path from 'path'
import { Idl, Program, AnchorProvider, setProvider } from '@coral-xyz/anchor'
import { Connection, PublicKey, Keypair } from '@solana/web3.js'
import NodeWallet from '@coral-xyz/anchor/dist/cjs/nodewallet'
import { cfg } from './cfg'
import { log } from './logger'

export function loadIdlFromFile(filePath: string): Idl {
  const resolved = path.resolve(filePath)
  log.info({ path: resolved }, 'loading IDL from file')

  const raw = fs.readFileSync(resolved, 'utf-8')
  const idl = JSON.parse(raw) as Idl

  if (!idl.instructions || idl.instructions.length === 0) {
    throw new Error(`IDL has no instructions: ${resolved}`)
  }

  log.info({ ixCount: idl.instructions.length }, 'IDL loaded from file')
  return idl
}

async function fetchIdlFromChain(address: string): Promise<Idl> {
  log.info({ address }, 'fetching IDL from chain')

  const conn = new Connection(cfg.rpcUrl, 'confirmed')
  // read-only provider, no signing needed
  const wallet = new NodeWallet(Keypair.generate())
  const provider = new AnchorProvider(conn, wallet, { commitment: 'confirmed' })
  setProvider(provider)

  const idl = await Program.fetchIdl(address, provider)
  if (!idl) {
    throw new Error(`no IDL found on-chain for ${address}`)
  }

  if (!idl.instructions || idl.instructions.length === 0) {
    throw new Error(`on-chain IDL has no instructions: ${address}`)
  }

  log.info({ address, ixCount: idl.instructions.length }, 'IDL fetched from chain')
  return idl
}

// accepts either a file path (.json) or an on-chain account address (base58)
export async function loadIdl(pathOrAddress?: string): Promise<Idl> {
  if (!pathOrAddress) {
    throw new Error('IDL_PATH is required -- set to a .json file path or on-chain program/IDL address')
  }

  // if it looks like a file path, load from file
  if (pathOrAddress.endsWith('.json') || pathOrAddress.includes('/') || pathOrAddress.includes('\\')) {
    return loadIdlFromFile(pathOrAddress)
  }

  // otherwise treat as on-chain address
  return fetchIdlFromChain(pathOrAddress)
}
