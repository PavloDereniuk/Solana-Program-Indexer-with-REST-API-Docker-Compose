import { describe, it, before } from 'node:test'
import assert from 'node:assert'
import { initDecoder, decodeTx, getSigners } from '../src/decoder'
import { loadIdlFromFile } from '../src/idl'
import { VersionedTransactionResponse, PublicKey } from '@solana/web3.js'

const PROGRAM_ID = 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4'

describe('decoder', () => {
  before(() => {
    const idl = loadIdlFromFile('./idl/jupiter_v6.json')
    initDecoder(idl, PROGRAM_ID)
  })

  it('should init without errors', () => {
    // if we got here, initDecoder worked
    assert.ok(true)
  })

  it('getSigners extracts correct number of signers', () => {
    const fakeTx = makeFakeTx({
      numRequiredSignatures: 2,
      accountKeys: [
        'So11111111111111111111111111111111111111112',
        'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
        PROGRAM_ID,
      ],
    })
    const signers = getSigners(fakeTx)
    assert.equal(signers.length, 2)
    assert.equal(signers[0], 'So11111111111111111111111111111111111111112')
  })

  it('decodeTx returns ixs for non-target programs too', () => {
    const fakeTx = makeFakeTx({
      numRequiredSignatures: 1,
      accountKeys: [
        'So11111111111111111111111111111111111111112',
        '11111111111111111111111111111111', // system program
      ],
      instructions: [
        { programIdIndex: 1, accountKeyIndexes: [0], data: Buffer.from([0, 0, 0, 0]) },
      ],
    })
    const ixs = decodeTx('fake-sig-123', fakeTx)
    assert.ok(ixs.length >= 1)
    assert.equal(ixs[0].programId, '11111111111111111111111111111111')
    assert.equal(ixs[0].ixName, null) // not our program, no decode
  })

  it('handles tx with no inner instructions', () => {
    const fakeTx = makeFakeTx({
      numRequiredSignatures: 1,
      accountKeys: ['So11111111111111111111111111111111111111112', PROGRAM_ID],
      instructions: [],
      innerInstructions: [],
    })
    const ixs = decodeTx('sig-empty', fakeTx)
    assert.equal(ixs.length, 0)
  })
})

// helper to build minimal fake tx objects for testing
function makeFakeTx(opts: {
  numRequiredSignatures: number
  accountKeys: string[]
  instructions?: any[]
  innerInstructions?: any[]
}): VersionedTransactionResponse {
  const keys = opts.accountKeys.map(k => new PublicKey(k))
  return {
    slot: 12345,
    blockTime: 1700000000,
    transaction: {
      message: {
        header: {
          numRequiredSignatures: opts.numRequiredSignatures,
          numReadonlySignedAccounts: 0,
          numReadonlyUnsignedAccounts: 0,
        },
        compiledInstructions: opts.instructions ?? [],
        getAccountKeys: () => ({
          keySegments: () => [keys],
        }),
        staticAccountKeys: keys,
        recentBlockhash: 'fake',
        addressTableLookups: [],
      } as any,
      signatures: ['fake-sig'],
    },
    meta: {
      err: null,
      fee: 5000,
      innerInstructions: opts.innerInstructions ?? [],
      loadedAddresses: { writable: [], readonly: [] },
      logMessages: [],
      preBalances: [],
      postBalances: [],
      preTokenBalances: [],
      postTokenBalances: [],
    },
    version: 0,
  } as any
}
