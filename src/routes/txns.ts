import { Router, Request, Response } from 'express'
import { query, queryOne } from '../db'

const router = Router()

// GET /api/txns -- filtered paginated list
router.get('/api/txns', async (req: Request, res: Response) => {
  try {
    const limit = clampInt(req.query.limit, 1, 100, 20)
    const offset = clampInt(req.query.offset, 0, 100000, 0)

    const conditions: string[] = []
    const params: any[] = []
    let paramIdx = 1

    if (req.query.ixName) {
      conditions.push(`t.sig IN (SELECT tx_sig FROM instructions WHERE ix_name = $${paramIdx++})`)
      params.push(req.query.ixName)
    }

    if (req.query.signer) {
      conditions.push(`$${paramIdx++} = ANY(t.signers)`)
      params.push(req.query.signer)
    }

    if (req.query.slotFrom) {
      const v = parseInt(req.query.slotFrom as string, 10)
      if (isNaN(v)) { res.status(400).json({ error: 'bad slotFrom' }); return }
      conditions.push(`t.slot >= $${paramIdx++}`)
      params.push(v)
    }

    if (req.query.slotTo) {
      const v = parseInt(req.query.slotTo as string, 10)
      if (isNaN(v)) { res.status(400).json({ error: 'bad slotTo' }); return }
      conditions.push(`t.slot <= $${paramIdx++}`)
      params.push(v)
    }

    const where = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : ''

    const sql = `
      SELECT t.sig, t.slot, t.block_time, t.err, t.fee, t.signers
      FROM transactions t
      ${where}
      ORDER BY t.slot DESC
      LIMIT $${paramIdx++} OFFSET $${paramIdx++}
    `
    params.push(limit, offset)

    const rows = await query(sql, params)

    // TODO: cursor-based pagination
    res.json({
      data: rows,
      meta: { limit, offset, count: rows.length },
    })
  } catch (e: any) {
    res.status(500).json({ error: 'query failed' })
  }
})

// GET /api/txns/:sig -- single txn with instructions
router.get('/api/txns/:sig', async (req: Request, res: Response) => {
  try {
    const { sig } = req.params

    const txn = await queryOne(
      'SELECT sig, slot, block_time, err, fee, signers FROM transactions WHERE sig = $1',
      [sig]
    )
    if (!txn) {
      res.status(404).json({ error: 'txn not found' })
      return
    }

    const ixs = await query(
      `SELECT ix_index, program_id, ix_name, ix_data, accounts, is_inner
       FROM instructions WHERE tx_sig = $1 ORDER BY ix_index`,
      [sig]
    )

    res.json({ ...txn, instructions: ixs })
  } catch (e: any) {
    res.status(500).json({ error: 'query failed' })
  }
})

function clampInt(val: any, min: number, max: number, def: number): number {
  if (val === undefined || val === null) return def
  const n = parseInt(val as string, 10)
  if (isNaN(n)) return def
  return Math.max(min, Math.min(max, n))
}

export default router
