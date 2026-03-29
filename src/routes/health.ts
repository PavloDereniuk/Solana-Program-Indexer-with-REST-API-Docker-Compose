import { Router } from 'express'
import { pool } from '../db'

const router = Router()
const startedAt = Date.now()

router.get('/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1')
    res.json({
      status: 'ok',
      uptime: Math.floor((Date.now() - startedAt) / 1000),
    })
  } catch (e: any) {
    res.status(500).json({ error: 'db unreachable' })
  }
})

export default router
