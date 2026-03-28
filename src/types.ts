export interface DecodedIx {
  txSig: string
  ixIndex: number
  programId: string
  ixName: string | null
  ixData: Record<string, any> | null
  accounts: string[]
  isInner: boolean
}

export interface TxnRecord {
  sig: string
  slot: number
  blockTime: Date | null
  err: any
  fee: number
  signers: string[]
  raw?: any
}

// what we get back from the API
export interface TxnWithIxs {
  sig: string
  slot: number
  block_time: string | null
  err: any
  fee: string
  signers: string[]
  instructions: Array<{
    ix_index: number
    program_id: string
    ix_name: string | null
    ix_data: any
    accounts: string[]
    is_inner: boolean
  }>
}
